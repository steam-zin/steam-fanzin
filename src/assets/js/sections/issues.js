// Magazine section: switch between issues and filter the table of contents
// by STEAM field.

import { loadIssues, renderLive } from '../lib/data.js';
import { t, localize } from '../lib/i18n.js';
import { escapeHtml } from '../lib/format.js';
import { FIELDS, fieldLabel } from '../lib/taxonomy.js';
import { newestFirst, personKey } from '../lib/journal.js';
import { siteUrl } from '../lib/paths.js';
import { addButton, edit, isEditing, linkMark, listItem, tell, textOf } from '../lib/edit.js';
import { setHtml } from '../lib/dom.js';

const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** "Broj 2"; in the editor a new one may not have a name yet. */
export const issueName = (issue) => localize(issue.title) || (isEditing() ? tell('Novi broj') : '');

/** The whole section, the newest issue first. `animate` fades the list in after a filter is chosen. */
export function issuesHtml(issues, { issueId, field = 'all' } = {}, animate = false) {
  const issue = issues.find((i) => i.id === issueId) ?? issues.at(-1);
  if (!issue) return addButton([issues, '']);
  // In the editor one that has no papers, or isn't on the site yet, can be removed
  const tools = (i) => (i.isNew || !i.articles.length ? listItem(i) : '');
  const mark = (i, key) => (i === issue ? edit([i, key]) : '');            // a click on another one opens it
  return `
      <div class="issues">
        <div class="issues__picker" role="tablist" aria-label="${escapeHtml(t('issues.choose'))}">
          ${newestFirst(issues).map((i) => `
            <button type="button" role="tab" class="issue-tab" data-issue="${escapeHtml(i.id)}" aria-selected="${i === issue}"${tools(i)}>
              ${i.cover ? `<img src="${escapeHtml(siteUrl(i.cover))}" alt="" width="40" height="57">` : '<i class="issue-tab__blank" aria-hidden="true"></i>'}
              <span><strong${mark(i, 'title')}>${escapeHtml(textOf(i.title, localize))}</strong><span${mark(i, 'schoolYear')}>${escapeHtml(i.schoolYear ?? '')}</span></span>
            </button>`).join('')}${addButton([issues, ''])}
        </div>
        ${issueTemplate(issue, field, animate)}
      </div>`;
}

export async function initIssues() {
  const root = document.querySelector('[data-issues]');
  if (!root) return;

  const state = { issueId: null, field: 'all' };
  let issues = [];
  const currentIssue = () => issues.find((issue) => issue.id === state.issueId) ?? issues.at(-1);

  const render = async (event, animate = false) => {
    issues = await loadIssues();
    const opened = event?.detail?.open?.issues;                // in the editor: what was just added or looked for
    if (opened) Object.assign(state, { issueId: opened, field: 'all' });
    setHtml(root, issuesHtml(issues, { issueId: currentIssue()?.id, field: state.field }, animate));
    bindTilt(root.querySelector('.issue__cover'));
  };

  root.addEventListener('click', (event) => {
    const issueButton = event.target.closest('[data-issue]');
    const fieldButton = event.target.closest('[data-filter-field]');

    if (issueButton) {
      state.issueId = issueButton.dataset.issue;
      // Keep the filter only if the new issue has articles in that field
      if (!currentIssue().articles.some((a) => a.field === state.field)) state.field = 'all';
      render(null, true);
    }
    if (fieldButton && !fieldButton.disabled) {
      const field = fieldButton.dataset.filterField;
      state.field = state.field === field ? 'all' : field;
      render(null, true);
    }
  });

  try {
    await renderLive(render);
  } catch (error) {
    console.error(error);
    root.innerHTML = `<p class="empty-state">${escapeHtml(t('issues.error'))}</p>`;
  }
}

function filterChips(issue, activeField) {
  const all = `
    <button class="chip chip--small" type="button" data-filter-field="all" aria-pressed="${activeField === 'all'}">
      ${escapeHtml(t('issues.allFields'))}
    </button>`;

  return all + FIELDS.map((field) => {
    const count = issue.articles.filter((a) => a.field === field.id).length;
    return `
      <button class="chip chip--small" type="button" data-filter-field="${field.id}" data-field="${field.id}"
              aria-pressed="${activeField === field.id}" ${count ? '' : 'disabled'}
              title="${escapeHtml(fieldLabel(field.id))}">
        <span class="chip__dot" aria-hidden="true"></span>${escapeHtml(fieldLabel(field.id))}
      </button>`;
  }).join('');
}

function issueTemplate(issue, activeField, animate) {
  const articles = issue.articles.filter((a) => activeField === 'all' || a.field === activeField);

  const toc = articles.map((article, index) => `
    <li data-field="${article.field}"${listItem(article)} style="animation-delay: ${index * 40}ms">
      <span${edit([article, 'field'])} class="toc__field" title="${escapeHtml(fieldLabel(article.field))}">${article.field}</span>
      <span class="toc__title"><span${edit([article, 'title'])}>${escapeHtml(article.title)}</span><span class="toc__author"${edit([article, 'author'])}>${escapeHtml(article.author)}</span></span>
      <span class="toc__page">${article.page || isEditing() ? `${escapeHtml(t('issues.page'))} <span${edit([article, 'page'])}>${article.page ?? ''}</span>` : ''}</span>
    </li>`).join('');

  // "116 stranica", "102 stranice"
  const pages = t(new Intl.PluralRules('hr').select(issue.pages ?? 0) === 'few' ? 'issues.pagesFew' : 'issues.pages');
  const editing = isEditing();
  const facts = [
    (issue.published || editing) && `<span${edit([issue, 'published'])}>${escapeHtml(textOf(issue.published, localize))}</span>`,
    (issue.pages || editing) && `<span${edit([issue, 'pages'])}>${issue.pages ?? ''}</span>${issue.pages ? ` ${escapeHtml(pages)}` : ''}`,
  ].filter(Boolean).join(' · ');

  return `
    <article class="issue" role="tabpanel">
      <div class="issue__side">
        <figure class="issue__cover">
          ${issue.cover ? `<img${edit([issue, 'cover'])} src="${escapeHtml(siteUrl(issue.cover))}" width="800" height="1132"
               alt="${escapeHtml(`${t('issues.coverAlt')}: ${issueName(issue)}`)}">` : addButton([issue, 'cover'])}
        </figure>
        <div class="issue__actions">
          ${issue.link ? `<a class="btn btn--primary"${linkMark([issue, 'link'])} href="${escapeHtml(issue.link)}" target="_blank" rel="noopener"><span${edit('issues.read')}>${escapeHtml(t('issues.read'))}</span></a>` : addButton([issue, 'link'])}
        </div>
      </div>
      <div class="issue__panel">
        <header class="issue__head">
          <h3${edit([issue, 'title'])}>${escapeHtml(textOf(issue.title, localize))}</h3>
          <p>${facts}</p>
        </header>
        <div class="issue__filter chip-row" role="group" aria-label="${escapeHtml(t('issues.filter'))}">
          ${filterChips(issue, activeField)}
        </div>
        <ol class="toc${animate ? ' toc--animate' : ''}" aria-label="${escapeHtml(t('issues.contents'))}">${toc}</ol>
        ${addButton([issue, 'articles'])}
        ${contributorsTemplate(issue)}
      </div>
    </article>`;
}

/** Students who made the illustrations and photos for the issue, each of them once. */
function contributorsTemplate(issue) {
  const people = [...new Map((issue.pictures ?? []).filter(({ author }) => author).map((picture) => [`${picture.kind} ${personKey(picture.author)}`, picture])).values()];
  if (!people.length && !isEditing()) return '';
  return `
    <div class="issue__contributors">
      <h4${edit('issues.contributors')}>${escapeHtml(t('issues.contributors'))}</h4>
      ${people.length ? `<ul${edit([issue, 'pictures'])}>
        ${people.map((person) => `
          <li><strong>${escapeHtml(person.author)}</strong>${person.class ? `, ${escapeHtml(person.class)}` : ''} <span>${escapeHtml(t(`issues.role.${person.kind}`))}</span></li>`).join('')}
      </ul>` : ''}
      ${addButton([issue, 'pictures'])}
    </div>`;
}

/** Slight 3D tilt of the cover following the pointer. */
function bindTilt(cover) {
  const image = cover?.querySelector('img');
  if (!image || prefersReducedMotion) return;

  cover.addEventListener('pointermove', (event) => {
    const box = cover.getBoundingClientRect();
    const x = (event.clientX - box.left) / box.width - 0.5;
    const y = (event.clientY - box.top) / box.height - 0.5;
    image.style.setProperty('--tilt-y', `${x * 10}deg`);
    image.style.setProperty('--tilt-x', `${-y * 10}deg`);
  });
  cover.addEventListener('pointerleave', () => {
    image.style.setProperty('--tilt-y', '0deg');
    image.style.setProperty('--tilt-x', '0deg');
  });
}
