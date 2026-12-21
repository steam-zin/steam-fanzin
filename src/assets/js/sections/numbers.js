// "Brojke": charts computed from the issues (lib/journal.js).

import { loadIssues, renderLive } from '../lib/data.js';
import { t } from '../lib/i18n.js';
import { escapeHtml } from '../lib/format.js';
import { FIELDS, fieldLabel } from '../lib/taxonomy.js';
import { newestFirst, numbersOf, picturesOf } from '../lib/journal.js';
import { openLightbox } from '../lib/lightbox.js';
import { siteUrl } from '../lib/paths.js';
import { edit, isEditing, listItem } from '../lib/edit.js';
import { setHtml } from '../lib/dom.js';
import { issueName } from './issues.js';

const ROTATION = 3500;   // ms each picture is shown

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

/** rows: [{ name, value, isPast, mark }]; in the editor also those without a number, which is typed there. */
function bars(rows) {
  const max = Math.max(1, ...rows.map((row) => row.value ?? 0));
  return `<ul class="bars">${rows.map(({ name, value, isPast, mark }) => `
        <li${isPast ? ' class="is-past"' : ''}><span class="bars__name">${escapeHtml(name)}</span><span class="bars__row"><i style="--size: ${((value ?? 0) / max).toFixed(4)}"></i><b${mark}>${value ?? ''}</b></span></li>`).join('')}
      </ul>`;
}

const byIssue = (issues, row, isTyped) => `
    <figure class="chart">
      ${head(row.id, row.total)}
      ${bars(issues.map((issue, i) => ({ name: issueName(issue), value: row.values[i], isPast: i < issues.length - 1, mark: isTyped ? edit([issue, row.id]) : '' })).filter((bar) => bar.value != null || bar.mark))}
    </figure>`;

/** Everything is computed from the issues; only the numbers of pages and copies are typed. */
export function numbersHtml(issues) {
  if (!issues.length) return '';
  const numbers = numbersOf(issues);
  const { papers, gallery, pages, copies, partners } = numbers;
  return `
    <div class="charts">
      ${papers.total ? papersChart(issues, numbers) : ''}
      ${gallery.total ? galleryChart(issues, numbers) : ''}
      ${[pages, copies].filter((row) => row.total || isEditing()).map((row) => byIssue(issues, row, true)).join('')}
      ${partners.total ? byIssue(issues, partners, false) : ''}
    </div>`;
}

export async function initNumbers() {
  const root = document.querySelector('[data-numbers]');
  if (!root) return;
  await renderLive(async () => setHtml(root, numbersHtml(await loadIssues())));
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
