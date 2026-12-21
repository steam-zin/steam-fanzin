// "Tijek": the phases of making each issue, one tab per issue.
// They are written by hand in sadrzaj/tijek.json (see lib/phases.js); a phase with
// news (`faza:` in the news file) gets a button that opens them.

import { loadTimeline, loadNews, renderLive } from '../lib/data.js';
import { t, localize, getLanguage } from '../lib/i18n.js';
import { escapeHtml } from '../lib/format.js';
import { phaseId, phasePeriod, phaseState } from '../lib/phases.js';
import { newestFirst } from '../lib/journal.js';
import { siteUrl } from '../lib/paths.js';
import { addButton, edit, listItem, textOf } from '../lib/edit.js';
import { setHtml } from '../lib/dom.js';

const CHECK = '<svg viewBox="0 0 18 18" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.5" aria-hidden="true"><path d="m3 9.5 4 4 8-9"/></svg>';

/** The colour of the strip shows the state and finished phases have a check mark; the words are for screen readers. */
const stateMark = (state) => `${state === 'done' ? CHECK : ''}<span class="visually-hidden">${escapeHtml(t(`activities.${state}`))}</span>`;

/**
 * Layout classes of the cards on wide screens: three in a row, and two where that
 * keeps the last row full (5 phases are 3 + 2, 4 are 2 + 2).
 */
function cardLayout(count) {
  const layout = [];
  while (layout.length < count) {
    const left = count - layout.length;
    const inRow = left === 4 || left <= 2 ? 2 : 3;
    const width = inRow === 2 ? 'phase--half ' : '';
    layout.push(...Array.from({ length: Math.min(inRow, left) }, (_, i) => width + (i === 0 ? 'phase--row-start' : i === inRow - 1 ? 'phase--row-end' : '')));
  }
  return layout;
}

function phaseTemplate(entry, phase, layout, news) {
  const id = phaseId(entry, phase);
  const state = phaseState(phase);
  const count = news.filter((n) => n.phase === id).length;
  const href = siteUrl(`news.html?faza=${id}`);
  return `
    <li class="phase phase--${state} ${layout}"${listItem(phase)}>
      <div class="phase__when"${edit([phase, 'start', 'end'])}>
        <strong>${escapeHtml(phasePeriod(phase, getLanguage()))}</strong>
        <span class="phase__state">${stateMark(state)}</span>
      </div>
      <div class="phase__what">
        <h4${edit([phase, 'title'])}>${escapeHtml(localize(phase.title))}</h4>
        <p${edit([phase, 'text'])}>${escapeHtml(localize(phase.text))}</p>
      </div>
      ${count ? `<div class="phase__news"><a class="btn btn--secondary btn--small" href="${escapeHtml(href)}"><span><span${edit('activities.news')}>${escapeHtml(t('activities.news'))}</span> (${count})</span></a></div>` : ''}
    </li>`;
}

/** `id`: the chosen one; without it the newest. */
export function activitiesHtml(timeline, id, news) {
  const current = timeline.find((entry) => entry.id === id) ?? timeline.at(-1);
  if (!current) return addButton([timeline, '']);
  // In the editor one that is empty, or isn't on the site yet, can be removed
  const tools = (entry) => (entry.isNew || !entry.phases.length ? listItem(entry) : '');
  const mark = (entry, key) => (entry === current ? edit([entry, key]) : '');            // a click on another one opens it
  const layout = cardLayout(current.phases.length);
  return `
      <div class="year-tabs" role="tablist" aria-label="${escapeHtml(t('issues.choose'))}">
        ${newestFirst(timeline).map((entry) => `
          <button type="button" role="tab" data-entry="${escapeHtml(entry.id)}" aria-selected="${entry === current}"${tools(entry)}>
            <strong${mark(entry, 'title')}>${escapeHtml(textOf(entry.title, localize))}</strong> <span${mark(entry, 'schoolYear')}>${escapeHtml(entry.schoolYear ?? '')}</span>
          </button>`).join('')}${addButton([timeline, ''])}
      </div>
      ${current.phases.length
        ? `<ol class="timeline">${current.phases.map((phase, i) => phaseTemplate(current, phase, layout[i], news)).join('')}</ol>`
        : `<p class="empty-state"${edit('activities.empty')}>${escapeHtml(t('activities.empty'))}</p>`}
      ${addButton([current, 'phases'])}`;
}

export async function initActivities() {
  const root = document.querySelector('[data-activities]');
  if (!root) return;

  let id;
  const render = async (event) => {
    id = event?.detail?.open?.timeline ?? id;                // in the editor: what was just added or looked for
    setHtml(root, activitiesHtml(await loadTimeline(), id, await loadNews().catch(() => [])));
  };

  root.addEventListener('click', async (event) => {
    const tab = event.target.closest('[data-entry]');
    if (!tab) return;
    id = tab.dataset.entry;
    await render();
    root.querySelector('[aria-selected="true"]').focus();
  });

  await renderLive(render);
}
