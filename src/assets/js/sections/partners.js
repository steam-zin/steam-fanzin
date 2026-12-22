// Partners of the project, by school years: a tab for every year shows the partners of that year, and a
// logo opens a card with all its people, of every year (sadrzaj/partneri.json). So a partner that isn't one
// any more is still in the years when it was. In the editor they are all together, without the tabs: there
// the years are chosen in the card of a partner. The browser opens and closes the cards (popover attribute);
// this only places an opened card next to its logo.

import { loadPartners, renderLive } from '../lib/data.js';
import { t } from '../lib/i18n.js';
import { escapeHtml } from '../lib/format.js';
import { partnerYears, partnersIn } from '../lib/journal.js';
import { siteUrl } from '../lib/paths.js';
import { addButton, edit, isEditing, listItem } from '../lib/edit.js';
import { setHtml, signHtml } from '../lib/dom.js';

const GAP = 12;
const bound = new WeakSet();

/** `schoolYear`: the chosen one; without it the newest. */
export function partnersHtml(partners, schoolYear) {
  const years = isEditing() ? [] : partnerYears(partners);
  const current = years.includes(schoolYear) ? schoolYear : years[0];
  const shown = partnersIn(partners, isEditing() ? null : current);
  const name = (partner) => escapeHtml(partner.name);
  if (!shown.length) return addButton([partners, '']);
  return `
      ${years.length ? `<div class="year-tabs" role="tablist" aria-label="${escapeHtml(t('partners.choose'))}">
        ${years.map((year) => `<button type="button" role="tab" data-school-year="${escapeHtml(year)}" aria-selected="${year === current}">${escapeHtml(year)}</button>`).join('')}
      </div>` : ''}
      <ul class="partners">${shown.map((partner) => `
        <li${listItem(partner)}>
          <button${edit([partner, 'name', 'logo', 'years'])} class="partner${partner.wide ? ' partner--wide' : ''}" type="button" popovertarget="partner-${partner.id}">
            <img src="${escapeHtml(siteUrl(partner.logo))}" alt="${name(partner)}">
            <span class="partner__more" aria-hidden="true"></span>
          </button>
        </li>`).join('')}
      </ul>
      ${addButton([partners, ''])}
      ${shown.map((partner) => `
      <div class="pop-card partner-card" id="partner-${partner.id}" popover>
        <button class="icon-btn pop-card__close" type="button" popovertarget="partner-${partner.id}" popovertargetaction="hide" aria-label="${escapeHtml(t('article.close'))}">${signHtml('close')}</button>
        <h3>${name(partner)}</h3>
        ${partner.since ? `<p class="pop-card__note">${escapeHtml(t('partners.since'))} <strong>${escapeHtml(partner.since)}</strong></p>` : ''}
        <ul>${partner.people.map((person) => `
          <li><span>${escapeHtml(person.name)}</span> <span class="partner-card__count" tabindex="0">${person.years.length}<span class="partner-card__years">${person.years.map((year) => `<span>${escapeHtml(year)}</span>`).join('')}</span></span></li>`).join('')}
        </ul>
      </div>`).join('')}`;
}

export async function initPartners() {
  const root = document.querySelector('[data-partners]');
  if (!root) return;

  let year;
  const render = async () => { setHtml(root, partnersHtml(await loadPartners(), year)); bindCards(root); };

  root.addEventListener('click', async (event) => {
    const tab = event.target.closest('[data-school-year]');
    if (!tab) return;
    year = tab.dataset.schoolYear;
    await render();
    root.querySelector('[aria-selected="true"]').focus();
  });

  await renderLive(render);
}

function bindCards(root) {
  const header = document.querySelector('.site-header');

  for (const button of root.querySelectorAll('.partner')) {
    if (bound.has(button)) continue;
    bound.add(button);
    const card = document.getElementById(button.getAttribute('popovertarget'));

    const place = () => {
      const logo = button.getBoundingClientRect();
      const { offsetWidth: width, offsetHeight: height } = card;
      const maxLeft = document.documentElement.clientWidth - width - GAP;
      const maxTop = innerHeight - height - GAP;
      let left = logo.left + logo.width / 2 - width / 2;
      let top = logo.bottom + GAP;                                          // below the logo,
      if (top > maxTop) top = logo.top - GAP - height;                      // else above,
      if (top < header.offsetHeight + GAP) {                                // else beside it
        top = logo.top;
        if (logo.right + GAP <= maxLeft) left = logo.right + GAP;
        else if (logo.left - GAP - width >= GAP) left = logo.left - GAP - width;
      }
      card.style.left = `${Math.max(GAP, Math.min(left, maxLeft))}px`;
      card.style.top = `${Math.max(GAP, Math.min(top, maxTop))}px`;
    };

    // The school years of a person open above its number, or below it where the card ends above
    const turn = (event) => {
      const years = event.target.closest('.partner-card__count')?.lastElementChild;
      if (!years) return;
      years.classList.remove('is-below');
      years.classList.toggle('is-below', years.getBoundingClientRect().top < card.getBoundingClientRect().top + GAP);
    };
    card.addEventListener('pointerover', turn);
    card.addEventListener('focusin', turn);

    card.addEventListener('toggle', (event) => {
      const open = event.newState === 'open';
      button.classList.toggle('is-open', open);
      if (open) place();
      for (const type of ['scroll', 'resize']) (open ? addEventListener : removeEventListener)(type, place, { passive: true });
    });
  }
}
