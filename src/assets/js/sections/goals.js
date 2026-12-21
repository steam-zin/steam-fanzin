// "Ciljevi projekta" (sadrzaj/ciljevi.json).

import { loadJson, renderLive } from '../lib/data.js';
import { localize } from '../lib/i18n.js';
import { escapeHtml } from '../lib/format.js';
import { siteUrl } from '../lib/paths.js';
import { addButton, edit, listItem } from '../lib/edit.js';
import { setHtml } from '../lib/dom.js';

export const goalsHtml = (goals) => (!goals.length ? addButton([goals, '']) : `
      <ul class="goals">${goals.map((goal) => `
        <li class="goal"${listItem(goal)}>
          <img${edit([goal, 'image'])} class="goal__picture" src="${escapeHtml(siteUrl(goal.image))}" alt="" width="480" height="480">
          <div>
            <h3${edit([goal, 'title'])}>${escapeHtml(localize(goal.title))}</h3>
            <p${edit([goal, 'text'])}>${escapeHtml(localize(goal.text))}</p>
          </div>
        </li>`).join('')}
      </ul>
      ${addButton([goals, ''])}`);

export async function initGoals() {
  const root = document.querySelector('[data-goals]');
  if (root) await renderLive(async () => setHtml(root, goalsHtml(await loadJson('goals'))));
}
