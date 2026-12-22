// "Brojke": charts computed from the issues and the partners (lib/journal.js).

import { loadIssues, loadPartners, renderLive } from '../lib/data.js';
import { t } from '../lib/i18n.js';
import { escapeHtml } from '../lib/format.js';
import { FIELDS, fieldLabel } from '../lib/taxonomy.js';
import { coverMark, newestFirst, numbersOf, partnerCount, picturesOf } from '../lib/journal.js';
import { openLightbox } from '../lib/lightbox.js';
import { siteUrl } from '../lib/paths.js';
import { edit, isEditing, listItem } from '../lib/edit.js';
import { setHtml } from '../lib/dom.js';
import { issueName } from './issues.js';

const ROTATION = 3500;   // ms each picture is shown
const MAX_ISSUES = 10;   // on one shelf
const MAX_SHEETS = 16;   // in one stack
const STACK_HEIGHT = 152;   // px, the highest one with its cover

const label = (id) => escapeHtml(t(`numbers.${id}`));
const head = (id, total) => `<figcaption><h4${edit(`numbers.${id}`)}>${label(id)}</h4><strong class="chart__total" data-count="${total}">${total}</strong></figcaption>`;

const TIP = '<div class="chart-tip" aria-hidden="true" hidden><strong></strong><span></span></div>';

/** One paper = one sheet on the pile above its STEAM letter. */
function papersChart(issues, { papers }) {
  const piles = FIELDS.map((field) => ({
    field: field.id,
    papers: issues.flatMap((issue) => issue.articles.filter((article) => article.field === field.id).map((article) => ({ ...article, issue }))),
  }));
  const tallest = Math.max(...piles.map((pile) => pile.papers.length));
  return `
    <figure class="chart chart--papers" style="--tallest: ${tallest}">
      ${head('papers', papers.total)}
      <ol class="piles">
        ${piles.map((pile) => `
        <li class="pile" data-field="${pile.field}">
          <span class="pile__count">${pile.papers.length}</span>
          <ul>${pile.papers.map(({ title, author, page, issue }, i) => {
            const source = `${escapeHtml(issueName(issue))}${page ? `, ${escapeHtml(t('issues.page'))} ${page}` : ''}`;
            return `<li style="--i: ${i}"><button type="button" class="sheet" data-title="${escapeHtml(title)}" data-text="${escapeHtml(author)} · ${source}" aria-label="${escapeHtml(title)}, ${escapeHtml(author)}, ${source}"></button></li>`;
          }).join('')}</ul>
          <strong class="pile__letter">${pile.field}</strong>
          <span class="pile__label"${edit(`field.${pile.field}`)}>${escapeHtml(fieldLabel(pile.field))}</span>
        </li>`).join('')}
      </ol>
      ${TIP}
    </figure>`;
}

/** Illustrations and photos, one at a time (see rotate), with who made it. A click opens them large, with arrows. */
function galleryChart(issues, { gallery }) {
  const pictures = issues.flatMap((issue) => picturesOf(issue).map((picture) => ({ ...picture, issue })));
  const note = (picture) => escapeHtml([picture.class, issueName(picture.issue), t(`issues.role.${picture.kind}`)].filter(Boolean).join(' · '));
  return `
    <figure class="chart chart--pictures">
      ${head('gallery', gallery.total)}
      <button${edit(...newestFirst(issues).map((issue) => [issue, 'pictures']))} class="drawings" type="button" aria-label="${label('gallery')}: ${escapeHtml(t('article.openPhoto'))}">
        ${pictures.map((picture, i) => `<img${listItem(picture)}${i ? '' : ' class="is-current"'} src="${escapeHtml(siteUrl(picture.image))}" alt="" loading="lazy" data-author="${escapeHtml(picture.author)}" data-note="${note(picture)}">`).join('')}
      </button>
      <p class="drawings__author"><strong>${escapeHtml(pictures[0].author)}</strong><span>${note(pictures[0])}</span></p>
    </figure>`;
}

/** In the colour of the issue, which is taken from its cover (home.css shows only one spot of it). */
const coverStyle = ({ cover }) => (cover ? `background-image: url("${siteUrl(cover)}")` : '');

/** Pages: the issue as a book, with the mark from its cover on the spine; how thick it is depends on `--value` (home.css). */
const book = (issue, value, { name, mark }) => `<span class="book" title="${escapeHtml(name)}" style="${escapeHtml(value ? coverStyle(issue) : '')}"><span class="book__title"><strong>STEAM fanzin</strong> ${mark}</span></span>`;

/**
 * Copies: a stack of the printed issue seen from its corner, with the cover on top (drawn in home.css). One sheet
 * is 10 copies, or more of them once the stack would be too high.
 */
function stackOf(values) {
  const highest = Math.max(1, ...values.map((value) => value ?? 0));
  const copies = [10, 20, 25, 50, 100, 250, 500, 1000].find((size) => highest / size <= MAX_SHEETS) ?? highest / MAX_SHEETS;
  const cover = Math.min(62, 164 / values.length);           // about how high the cover on top is: fewer issues = wider stacks
  const sheet = Math.min(10, Math.floor((STACK_HEIGHT - cover) / Math.ceil(highest / copies)));   // whole pixels, so all of them are the same
  return (issue, value) => (value ? `<span class="stack" style="${escapeHtml(`--sheet: ${sheet}px; --sheets: ${Math.max(1, Math.round(value / copies))}; ${coverStyle(issue)}`)}"><i class="stack__cover"></i><i class="stack__spines"></i><i class="stack__pages"></i></span>` : '');
}

/**
 * The pages or copies of every issue on a shelf, from the first issue to the newest. They are typed in the editor,
 * so there it has every issue, also without a number; visitors see the last ones that fit (`total` counts all).
 */
function shelfChart(issues, { id, values, total }) {
  const all = issues.map((issue, i) => ({ issue, name: issueName(issue), mark: coverMark(issues, i), value: values[i] }));
  const shown = isEditing() ? all : all.filter(({ value }) => value != null).slice(-MAX_ISSUES);
  const draw = id === 'pages' ? book : stackOf(shown.map(({ value }) => value));
  const short = (name) => (shown.length > 5 ? name.match(/\d+/)?.[0] ?? name : name);   // "Broj 12" → "12" once there are many
  return `
    <figure class="chart">
      ${head(id, total)}
      <ol class="shelf shelf--${id}">${shown.map(({ issue, name, mark, value }, i) => `
        <li${value ? '' : ' class="is-empty"'} style="--i: ${i}; --value: ${value ?? 0}"><b${edit([issue, id])}>${value ?? ''}</b>${draw(issue, value, { name, mark })}${id === 'copies' ? `<span class="shelf__name" title="${escapeHtml(name)}">${escapeHtml(short(name))}</span>` : ''}</li>`).join('')}
      </ol>
    </figure>`;
}

/** Everything is computed from the issues and the partners; only the numbers of pages and copies are typed. */
export function numbersHtml(issues, partners) {
  const numbers = numbersOf(issues);
  const { papers, gallery, pages, copies } = numbers;
  const partnersTotal = partnerCount(partners);
  if (!issues.length && !partnersTotal) return '';
  return `
    <div class="charts">
      ${papers.total ? papersChart(issues, numbers) : ''}
      ${gallery.total ? galleryChart(issues, numbers) : ''}
      ${issues.length ? [pages, copies].filter((row) => row.total || isEditing()).map((row) => shelfChart(issues, row)).join('') : ''}
      ${partnersTotal ? `<figure class="chart chart--single">${head('partners', partnersTotal)}</figure>` : ''}
    </div>`;
}

export async function initNumbers() {
  const root = document.querySelector('[data-numbers]');
  if (!root) return;
  await renderLive(async () => setHtml(root, numbersHtml(await loadIssues(), await loadPartners())));
  bindTip(root);
  root.addEventListener('click', (event) => {
    const drawings = event.target.closest('.drawings');
    if (!drawings) return;
    const all = [...drawings.querySelectorAll('img')];
    openLightbox(all.map((image) => ({ src: image.src, caption: `${image.dataset.author}, ${image.dataset.note}` })), all.findIndex((image) => image.classList.contains('is-current')));
  });
  rotate(root);
  animate(root);
}

/** Which paper it is: on hover, focus and touch. */
function bindTip(root) {
  const hide = () => root.querySelectorAll('.chart-tip').forEach((tip) => { tip.hidden = true; });
  const show = (event) => {
    const item = event.target.closest?.('[data-title]');
    hide();
    if (!item) return;
    const chart = item.closest('.chart');
    const tip = chart.querySelector('.chart-tip');
    tip.hidden = false;
    tip.firstElementChild.textContent = item.dataset.title;
    tip.lastElementChild.textContent = item.dataset.text;
    const frame = chart.getBoundingClientRect();
    const box = item.getBoundingClientRect();
    const left = box.left - frame.left + box.width / 2 - tip.offsetWidth / 2;
    tip.style.left = `${Math.max(8, Math.min(left, frame.width - tip.offsetWidth - 12))}px`;
    tip.style.top = `${box.top - frame.top - tip.offsetHeight - 10}px`;
  };
  for (const type of ['pointerover', 'focusin', 'click']) root.addEventListener(type, show);
  root.addEventListener('pointerleave', hide);
  root.addEventListener('focusout', hide);
  root.addEventListener('keydown', (event) => { if (event.key === 'Escape') hide(); });
}

/** Every few seconds the next picture slides in. Waits while nobody sees it: off screen, in another tab, under the large view. */
function rotate(root) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  setInterval(() => {
    const drawings = root.querySelector('.drawings');
    const images = drawings ? [...drawings.children] : [];
    const { top, bottom } = drawings?.getBoundingClientRect() ?? {};
    if (images.length < 2 || isEditing() || document.hidden || bottom < 0 || top > innerHeight || document.querySelector('dialog[open]')) return;

    const at = images.findIndex((image) => image.classList.contains('is-current'));
    const next = images[(at + 1) % images.length];
    next.loading = images[(at + 2) % images.length].loading = 'eager';
    if (!next.complete) return;                              // still loading: try again next time
    images.forEach((image, i) => { image.className = i === at ? 'is-leaving' : image === next ? 'is-current' : ''; });

    const [name, note] = root.querySelector('.drawings__author').children;
    name.textContent = next.dataset.author;
    note.textContent = next.dataset.note;
  }, ROTATION);
}

/** The charts grow when they come into view. Skipped if they are already visible, so nothing jumps back. */
function animate(root) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches || !('IntersectionObserver' in window)) return;
  const observer = new IntersectionObserver((entries) => {
    for (const { isIntersecting, target } of entries) {
      if (!isIntersecting) continue;
      observer.unobserve(target);
      target.classList.remove('is-waiting');
      countUp(target.querySelector('[data-count]'));
    }
  }, { threshold: 0.35 });
  for (const chart of root.querySelectorAll('.chart')) {
    if (chart.getBoundingClientRect().top < innerHeight) continue;
    chart.classList.add('is-waiting');
    observer.observe(chart);
  }
}

function countUp(element) {
  const target = Number(element.dataset.count);
  const start = performance.now();
  const step = (now) => {
    const progress = Math.min(Math.max(now - start, 0) / 900, 1);
    element.textContent = Math.round(target * (1 - (1 - progress) ** 3));
    if (progress < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}
