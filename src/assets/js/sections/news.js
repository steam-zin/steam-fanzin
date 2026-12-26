// News: latest news on the home page, the archive with filters, and a single article.
// The editor (/editor/) shows the same pages and marks what can be changed (lib/edit.js).

import { loadJson, loadCategories, loadNews, loadTimeline, renderLive } from '../lib/data.js';
import { t, inLanguage, localize, getLanguage, richText } from '../lib/i18n.js';
import { escapeHtml, formatDate, partStyle, readingMinutes } from '../lib/format.js';
import { allCategories, isIn } from '../lib/taxonomy.js';
import { plainText, shorten, shortenRich, toRich } from '../lib/markdown.js';
import { MAGAZINE_CATEGORY } from '../lib/news-file.js';
import { HILLS } from '../lib/hills.js';
import { issueTitle } from '../lib/journal.js';
import { allPhases } from '../lib/phases.js';
import { bindReadMore } from '../lib/read-more.js';
import { publicPageUrl, siteUrl } from '../lib/paths.js';
import { addButton, edit, isEditing, languageRow, listItem, newsMark, tell, textOf } from '../lib/edit.js';
import { setHtml, signHtml } from '../lib/dom.js';
import { bindGallery, sectionHtml, wordsOf } from './blocks.js';

const PAGE_SIZE = 9;
/** How many are on the home page. */
export const LATEST = 3;
/** How many characters of the text are on a card; the rest is under "Pročitaj više". */
const CARD_TEXT = { default: 140, wide: 280 };

const articleHref = (item) => `article.html?id=${encodeURIComponent(item.id)}`;

/** What is on the card of a news: its summary, which is seen only there, or its text. */
export function leadOf({ summary, sections = [] }) {
  const lead = (lang) => summary?.[lang] || toRich(sections.map(({ text }) => text?.[lang]).filter(Boolean).join('\n\n'));
  return { hr: lead('hr'), en: lead('en') };
}


// ---------- Templates -----------------------------------------------------

const categoryTags = (item, marks = '') => item.categories
  .map((category) => `<span class="tag"${marks} style="--field: ${escapeHtml(category.color)}">${escapeHtml(localize(category))}</span>`).join('');

// News without a photo: the hills from the illustration
const PLACEHOLDER = `<svg class="news-card__hills" viewBox="100 -170 700 438" preserveAspectRatio="xMidYMax slice" aria-hidden="true">${HILLS}</svg>`;


const readButton = (name, key) => `<button class="news-card__read" type="button" data-read="${name}" aria-expanded="${name === 'less'}"><span${edit(key)}>${escapeHtml(t(key))}</span>${signHtml(name)}</button>`;

/** Its beginning, and the whole text that opens with "Pročitaj više" (lib/read-more.js). */
function leadHtml(text, max) {
  const { html, isCut } = shortenRich(text, max);
  if (!isCut) return `<p class="news-card__summary">${html}</p>`;
  const paragraphs = text.trim().split(/\n{2,}/).map((part) => `<p>${richText(part).replaceAll('\n', '<br>')}</p>`).join('');
  return `<p class="news-card__summary">${html} ${readButton('more', 'news.readMore')}</p>
          <div class="news-card__whole"><div class="news-card__text">${paragraphs}</div>${readButton('less', 'news.readLess')}</div>`;
}

/** variant: 'default' | 'wide' */
export function newsCard(item, { variant = 'default', href = articleHref(item) } = {}) {
  const media = item.image
    ? `<img src="${escapeHtml(siteUrl(item.image))}"${partStyle(item.imagePart)} alt="" ${variant === 'wide' ? 'fetchpriority="high"' : 'loading="lazy"'}>`
    : PLACEHOLDER;

  return `
    <article class="news-card news-card--${variant}"${newsMark(item)}>
      <div class="news-card__media">${media}${item.categories.length ? `<div class="news-card__tags">${categoryTags(item)}</div>` : ''}</div>
      <div class="news-card__body">
        <h3 class="news-card__title"><a href="${escapeHtml(href)}">${escapeHtml(localize(item.title) || (isEditing() ? item.title.en || tell('Nova vijest') : ''))}</a></h3>
        <div class="news-card__lead">${leadHtml(localize(leadOf(item)), CARD_TEXT[variant])}</div>
        <time class="news-card__date" datetime="${escapeHtml(item.date)}">${formatDate(item.date, getLanguage())}</time>
      </div>
      <span class="news-card__more" aria-hidden="true">${signHtml('right')}</span>
    </article>`;
}

/** The full article: its sections one after another. In the editor the empty parts are there too, so they can be filled in. */
export function articleTemplate(item, { timeline = [], versions = null } = {}) {
  const title = textOf(item.title, localize);
  const minutes = readingMinutes(wordsOf(item.sections));
  const editing = isEditing();

  const documents = item.documents?.length
    ? `<section class="article__documents">
         <h2>${escapeHtml(t('article.documents'))}</h2>
         <ul>${item.documents.map(documentTemplate).join('')}</ul>
         ${addButton([item, 'documents'])}
       </section>`
    : '';

  const gallery = item.gallery?.length
    ? `<section class="article__gallery">
         <h2>${escapeHtml(t('article.gallery'))} <span class="muted">(${item.gallery.length})</span></h2>
         <div class="gallery" data-gallery>
           ${item.gallery.map((src, i) => `
             <button type="button"${listItem(item.gallery, i)}${edit([item.gallery, String(i)])} data-index="${i}" aria-label="${escapeHtml(t('article.openPhoto'))} ${i + 1}">
               <img src="${escapeHtml(siteUrl(src))}" alt="" loading="lazy">
             </button>`).join('')}
         </div>
         ${addButton([item, 'gallery'])}
       </section>`
    : '';

  return `${editing ? languageRow(versions, 'container--narrow') : ''}
    <header class="article__header container container--narrow">
      <p class="meta">
        ${item.categories.length ? categoryTags(item, edit([item, 'categories', 'phase'])) : `<button type="button" class="edit-add"${edit([item, 'categories', 'phase'])}>＋ ${tell('Kategorija')}</button>`}
        <time${edit([item, 'date'])} datetime="${escapeHtml(item.date)}">${formatDate(item.date, getLanguage())}</time>
        <span>${minutes} ${escapeHtml(t('article.minutes'))}</span>
      </p>
      <h1 class="article__title"${edit([item, 'title'])}>${escapeHtml(title)}</h1>
      ${articleFacts(item, timeline)}
      ${editing ? coverTemplate(item) : ''}
    </header>
    ${item.sections.map((section) => sectionHtml(section, 'article__section')).join('')}
    <div class="container container--narrow">
      ${editing ? `<div class="article__add">${addButton([item, 'sections'])}${documents ? '' : addButton([item, 'documents'])}${gallery ? '' : addButton([item, 'gallery'])}</div>` : ''}
      ${documents}
      ${gallery}
    </div>`;
}

/** Only in the editor: the photo and the summary of the news are seen in the block of news, not in the news itself. */
const coverTemplate = (item) => `
      <div class="article__cover">
        ${item.image ? `<span class="article__cover-image"${listItem(item, 'image')}><img${edit([item, 'image'])} src="${escapeHtml(siteUrl(item.image))}"${partStyle(item.imagePart)} alt=""></span>` : addButton([item, 'image'])}
        <div>
          ${item.summary ? `<p class="article__summary"${listItem(item, 'summary')}${edit([item, 'summary'])}>${richText(textOf(item.summary, localize))}</p>` : addButton([item, 'summary'])}
        </div>
      </div>`;

/** One downloadable document: icon with the file type, name, size. */
function documentTemplate(doc) {
  const [, type = ''] = doc.file.match(/\.(\w+)$/) ?? [];
  const ext = type.toUpperCase().slice(0, 4);
  const size = doc.size ? formatSize(doc.size) : '';
  return `
    <li${listItem(doc)}>
      <a class="document" href="${escapeHtml(siteUrl(doc.url))}" download="${escapeHtml(doc.name ? `${doc.name}.${type}` : doc.file)}" target="_blank" rel="noopener">
        <span class="document__icon" data-ext="${escapeHtml(ext.toLowerCase())}">${escapeHtml(ext)}</span>
        <span class="document__text">
          <strong${edit([doc, 'name'])}>${escapeHtml(doc.name || doc.file)}</strong>
          <span>${escapeHtml([ext, size].filter(Boolean).join(' · '))}</span>
        </span>
        <span class="btn btn--secondary btn--small document__action"><span${edit('article.download')}>${escapeHtml(t('article.download'))}</span></span>
      </a>
    </li>`;
}

function formatSize(bytes) {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1).replace('.', getLanguage() === 'en' ? '.' : ',')} MB`;
}

/** "Autor/ica: Ana Anić   Faza časopisa: Informacijska pismenost" → all news of that phase. The phase is chosen with the category. */
function articleFacts(item, timeline) {
  const found = allPhases(timeline).find(({ id }) => id === item.phase);
  const author = (item.author || isEditing()) && `<span class="article__author">${escapeHtml(t('article.author'))}: <strong${edit([item, 'author'])}>${escapeHtml(item.author)}</strong></span>`;
  const phase = found && `<span class="article__phase"${listItem(item, 'phase')}>${escapeHtml(t('article.phase'))}: <a href="${escapeHtml(siteUrl(`news.html?faza=${item.phase}`))}">${escapeHtml(localize(found.phase.title))}</a></span>`;
  return author || phase ? `<p class="article__facts">${[author, phase].filter(Boolean).join(' ')}</p>` : '';
}

const emptyState = (text) => `<p class="empty-state">${escapeHtml(text)}</p>`;
const errorState = () => emptyState(t('news.error'));


// ---------- Home: latest news ----------------------------------------------

export function latestNewsHtml(news) {
  return news.length
    ? news.slice(0, LATEST).map((item) => newsCard(item)).join('')
    : emptyState(t('news.empty'));
}

export async function initLatestNews() {
  const root = document.querySelector('[data-latest-news]');
  if (!root) return;

  bindReadMore(root);
  try {
    await renderLive(async () => setHtml(root, latestNewsHtml(await loadNews())));
  } catch (error) { console.error(error); root.innerHTML = errorState(); }
}


// ---------- News page: archive with filters ----------------------------------
// Filters live in the address, so a filtered list can be linked to:
//   news.html?kategorija=radionica&godina=2026./2027.  or  ?faza=broj-3-2026-2027-informacijska-pismenost

export function archiveState(params) {
  const phase = params.get('faza') ?? '';
  return {
    // Phases belong to the magazine: a link with only a phase (from the timeline) opens that category
    category: params.get('kategorija') ?? (phase ? MAGAZINE_CATEGORY : 'all'),
    year: params.get('godina') ?? 'all',
    phase,
    query: '',
    visible: PAGE_SIZE,
  };
}

/** The HTML of every part of the archive for the chosen filters. */
export function archiveParts(news, timeline, state, known = []) {
  if (isEditing()) news = [...news].sort((a, b) => b.startedAs - a.startedAs);      // what isn't published yet comes first
  const matches = (item, ignoreCategory = false) => {
    if (!ignoreCategory && state.category !== 'all' && !isIn(item, state.category)) return false;
    if (state.year !== 'all' && item.schoolYear !== state.year) return false;
    if (state.phase && item.phase !== state.phase) return false;
    if (!state.query) return true;
    const haystack = `${localize(item.title)} ${plainText(localize(item.summary))} ${wordsOf(item.sections)}`.toLowerCase();
    return haystack.includes(state.query.toLowerCase());
  };

  // Counts follow the other filters, so an empty category is visible at a glance
  const pool = news.filter((item) => matches(item, true));
  const count = (id) => (id === 'all' ? pool.length : pool.filter((item) => isIn(item, id)).length);
  const chip = (id, label, category) => `
      <button class="chip" type="button" data-category="${id}"${category ? `${listItem(category)} style="--field: ${escapeHtml(category.color)}"` : ''}
              aria-pressed="${state.category === id}" ${id !== 'all' && !count(id) && !isEditing() ? 'disabled' : ''}>
        ${category ? '<span class="chip__dot" aria-hidden="true"></span>' : ''}<span${category ? edit([category, 'name']) : ''}>${escapeHtml(label)}</span>
        <span class="chip__count">${count(id)}</span>
      </button>`;

  const years = [...new Set(news.map((n) => n.schoolYear))].sort().reverse();

  // Only phases that have news are offered
  const phases = Map.groupBy(allPhases(timeline).filter(({ id }) => news.some((n) => n.phase === id)), ({ entry }) => entry);

  let results = news.filter((item) => matches(item));
  const filtered = state.category !== 'all' || state.year !== 'all' || state.phase || state.query;

  // Without filters the newest item is shown large
  const featured = !filtered && results.length > 3 ? results[0] : null;
  if (featured) results = results.slice(1);
  const shown = results.slice(0, state.visible);
  const extra = featured ? 1 : 0;

  return {
    chips: chip('all', t('news.filterAll'))
      + allCategories(news, known).map((category) => chip(category.id, localize(category), category)).join(''),
    years: `<option value="all">${escapeHtml(t('news.allYears'))}</option>`
      + years.map((y) => `<option value="${y}" ${state.year === y ? 'selected' : ''}>${y}</option>`).join(''),
    phases: `<option value="">${escapeHtml(t('news.allPhases'))}</option>`
      + [...phases].map(([entry, list]) => `<optgroup label="${escapeHtml([localize(issueTitle(entry)), entry.schoolYear].filter(Boolean).join(' '))}">${
        list.map(({ id, phase }) => `<option value="${id}" ${state.phase === id ? 'selected' : ''}>${escapeHtml(localize(phase.title))}</option>`).join('')}</optgroup>`).join(''),
    hidePhases: !phases.size || (state.category !== MAGAZINE_CATEGORY && !state.phase),        // a chosen one stays with every category
    featured: featured ? newsCard(featured, { variant: 'wide' }) : '',
    grid: !news.length ? emptyState(t('news.empty')) : shown.length
      ? shown.map((item) => newsCard(item)).join('')
      : `<div class="empty-state"><p${edit('news.noResults')}>${richText(t('news.noResults'))}</p>
           <button class="btn btn--secondary btn--small" type="button" data-reset><span${edit('news.reset')}>${escapeHtml(t('news.reset'))}</span></button></div>`,
    counter: t('news.showing')
      .replace('{shown}', shown.length + extra)
      .replace('{total}', results.length + extra),
    hideCounter: !shown.length,
    hideMore: shown.length >= results.length,
  };
}

export async function initNewsArchive() {
  const root = document.querySelector('[data-news-archive]');
  if (!root) return;

  const categories = root.querySelector('[data-categories]');
  const yearSel  = root.querySelector('[data-year]');
  const phaseSel = root.querySelector('[data-phase]');
  const search   = root.querySelector('[data-search]');
  const featured = root.querySelector('[data-featured]');
  const grid     = root.querySelector('[data-grid]');
  const counter  = root.querySelector('[data-count-label]');
  const more     = root.querySelector('[data-load-more]');

  let news, timeline, known, chipsHtml;
  const load = async () => { [news, timeline, known] = await Promise.all([loadNews(), loadTimeline(), isEditing() ? loadCategories() : []]); };
  try { await load(); } catch (error) { console.error(error); grid.innerHTML = errorState(); return; }

  const state = archiveState(new URLSearchParams(location.search));

  const render = () => {
    const parts = archiveParts(news, timeline, state, known);
    const focused = document.activeElement?.closest?.('[data-category]')?.dataset.category;
    chipsHtml = parts.chips;
    setHtml(yearSel, parts.years);
    setHtml(phaseSel, parts.phases);
    yearSel.value = state.year;
    phaseSel.value = state.phase;
    phaseSel.closest('label').hidden = parts.hidePhases;
    phaseSel.classList.toggle('is-set', !!state.phase);
    yearSel.classList.toggle('is-set', state.year !== 'all');
    setHtml(featured, parts.featured);
    featured.hidden = !parts.featured;
    setHtml(grid, parts.grid);
    setHtml(counter, parts.counter);
    counter.hidden = parts.hideCounter;
    more.hidden = parts.hideMore;
    fitCategories(categories, chipsHtml);
    if (focused && !document.activeElement?.closest('[data-category]')) categories.querySelector(`[data-category="${focused}"]`)?.focus({ preventScroll: true });
  };

  const syncUrl = () => {
    const query = new URLSearchParams(isEditing() ? 'pregled' : '');
    if (state.category !== 'all' || state.phase) query.set('kategorija', state.category);
    if (state.year !== 'all') query.set('godina', state.year);
    if (state.phase) query.set('faza', state.phase);
    history.replaceState(null, '', `${location.pathname}${query.size ? `?${query}` : ''}`);
  };

  const update = () => { state.visible = PAGE_SIZE; syncUrl(); render(); };

  root.addEventListener('click', (event) => {
    const button = event.target.closest('[data-category]');
    if (button) {
      openMenu(false);
      state.category = button.dataset.category;
      update();
    }
    if (event.target.closest('[data-reset]')) {
      Object.assign(state, { category: 'all', year: 'all', phase: '', query: '' });
      search.value = '';
      update();
    }
  });

  // The menu with the categories that don't fit in the row
  const menu = root.querySelector('[data-more-menu]');
  const menuButton = menu.previousElementSibling;
  const openMenu = (open) => { menu.hidden = !open; menuButton.setAttribute('aria-expanded', String(open)); };
  menuButton.addEventListener('click', () => openMenu(menu.hidden));
  document.addEventListener('pointerdown', (event) => { if (!event.target.closest('[data-more]')) openMenu(false); });
  root.addEventListener('keydown', (event) => { if (event.key === 'Escape' && !menu.hidden) { openMenu(false); menuButton.focus(); } });
  new ResizeObserver(() => fitCategories(categories, chipsHtml)).observe(categories);
  document.fonts?.ready.then(() => fitCategories(categories, chipsHtml));

  yearSel.addEventListener('change', () => { state.year = yearSel.value; update(); });
  phaseSel.addEventListener('change', () => { state.phase = phaseSel.value; update(); });

  let debounce;
  search.addEventListener('input', () => {
    clearTimeout(debounce);
    debounce = setTimeout(() => { state.query = search.value.trim(); update(); }, 150);
  });

  more.addEventListener('click', () => { state.visible += PAGE_SIZE; render(); });

  bindReadMore(root);
  render();
  document.addEventListener('i18n:change', render);
  document.addEventListener('content:change', async () => {
    const before = allCategories(news, known);
    await load();
    const now = allCategories(news, known);
    // The chosen category may have another name now, or be gone
    if (state.category !== 'all' && !now.some(({ id }) => id === state.category)) {
      const chosen = before.find(({ id }) => id === state.category);
      state.category = (chosen && before.length === now.length && now.find(({ index }) => index === chosen.index)?.id) || 'all';
    }
    render();
  });
}

/** The categories stay in one row: those that don't fit go to the menu "Još". The chosen one is always in the row. */
function fitCategories(element, html) {
  const row = element.querySelector('[data-filter-chips]');
  const more = element.querySelector('[data-more]');
  setHtml(row, html);
  const chips = [...row.children];
  const rest = [];
  more.hidden = false;
  const gap = parseFloat(getComputedStyle(element).columnGap);
  const width = (item) => item.getBoundingClientRect().width + gap;
  const isRow = getComputedStyle(element).overflowX !== 'auto';            // on a phone the row is swiped instead (pages.css)
  const space = element.getBoundingClientRect().width + gap;
  const isAll = !isRow || chips.reduce((sum, chip) => sum + width(chip), 0) <= space + .5;

  if (!isAll) {
    const [first, ...others] = chips;                                      // "Sve"
    const chosen = others.find((chip) => chip.getAttribute('aria-pressed') === 'true');
    let left = space - width(first) - width(more) - (chosen ? width(chosen) : 0);
    let isFull = false;
    for (const chip of others.filter((other) => other !== chosen)) {
      isFull ||= width(chip) > left;
      if (isFull) rest.push(chip); else left -= width(chip);
    }
  }
  more.hidden = isAll;
  more.querySelector('[data-more-menu]').replaceChildren(...rest);
  element.classList.add('is-fitted');
}


// ---------- Article page -----------------------------------------------------

export async function initArticle() {
  const root = document.querySelector('[data-article]');
  if (!root) return;

  const related = document.querySelector('[data-related]');
  const body = root.querySelector('[data-article-body]');
  const params = new URLSearchParams(location.search);

  const render = async () => {
    const [news, timeline] = await Promise.all([loadNews(), loadTimeline().catch(() => [])]);
    const item = news.find((entry) => entry.id === params.get('id'));
    if (!item) {
      // A new one is only in the editor, which sends it a moment later
      if (!params.has('pregled') || isEditing()) setHtml(body, `<div class="container container--narrow">${emptyState(t('news.notFound'))}</div>`);
      return;
    }

    document.querySelector('meta[name="description"]')?.setAttribute('content', shorten(localize(leadOf(item)), 160));
    const versions = isEditing() ? await loadJson('versions') : null;
    setHtml(body, inLanguage(versions?.shown, () => articleTemplate(item, { timeline, versions })));

    // Related: with a category in common first, then the most recent others
    if (related) {
      const others = news.filter((entry) => entry.id !== item.id);
      const picks = [
        ...others.filter((entry) => item.categories.some(({ id }) => isIn(entry, id))),
        ...others.filter((entry) => !item.categories.some(({ id }) => isIn(entry, id))),
      ].slice(0, 3);
      setHtml(related.querySelector('[data-grid]'), picks.map((entry) => newsCard(entry)).join(''));
      related.hidden = !picks.length;
    }
  };

  root.querySelector('[data-copy-link]')?.addEventListener('click', async (event) => {
    const label = event.currentTarget.querySelector('span');
    const address = isEditing() ? publicPageUrl() : location.href;
    try {
      await navigator.clipboard.writeText(address);
      label.textContent = t('article.copied');
      setTimeout(() => { label.textContent = t('article.copy'); }, 2500);
    } catch {
      prompt(t('article.copy'), address);
    }
  });

  bindGallery(body);
  if (related) bindReadMore(related);
  try { await renderLive(render); } catch (error) { console.error(error); root.innerHTML = errorState(); }
}
