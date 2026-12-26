// "Ciljevi" on the home page (sadrzaj/ciljevi.json). The same look is on "O projektu" (blocks.js); its style is in components.css.

import { loadJson, renderLive } from '../lib/data.js';
import { localize, richText } from '../lib/i18n.js';
import { escapeHtml } from '../lib/format.js';
import { addButton, edit, listItem } from '../lib/edit.js';
import { setHtml } from '../lib/dom.js';

export const goalsHtml = (goals) => (!goals.length ? addButton([goals, '']) : `
      <ul class="goals">${goals.map((goal) => `
        <li class="goal"${listItem(goal)}><h4${edit([goal, 'title'])}>${escapeHtml(localize(goal.title))}</h4><p${edit([goal, 'text'])}>${richText(localize(goal.text))}</p></li>`).join('')}
      </ul>
      ${addButton([goals, ''])}`);

export async function initGoals() {
  const root = document.querySelector('[data-goals]');
  if (root) await renderLive(async () => setHtml(root, goalsHtml(await loadJson('goals'))));
}
