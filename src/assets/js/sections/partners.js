// Partners: a logo opens a card with the people. The list of faculties is in
// sadrzaj/partneri.json, the people are with each issue in sadrzaj/casopis.json ("partners").
// The browser opens and closes the cards (popover attribute); this only places
// an opened card next to its logo.

import { loadIssues, loadPartners, renderLive } from '../lib/data.js';
import { t, getLanguage } from '../lib/i18n.js';
import { escapeHtml } from '../lib/format.js';
import { partnersOf } from '../lib/journal.js';
import { siteUrl } from '../lib/paths.js';
import { addButton, edit, listItem } from '../lib/edit.js';
import { setHtml, signHtml } from '../lib/dom.js';
import { issueName } from './issues.js';

const GAP = 12;
const bound = new WeakSet();

/** "Broj 1 i Broj 2" */
const issuesText = (issues) => new Intl.ListFormat(getLanguage(), { type: 'conjunction' }).format(issues.map(issueName));

export function partnersHtml(partners, issues) {
  const shown = partnersOf(partners, issues);
  const name = (partner) => escapeHtml(partner.name);
  if (!shown.length) return addButton([partners, '']);
  return `
      <ul class="partners">${shown.map((partner) => `
        <li${listItem(partner)}>
          <button${edit([partner, 'name', 'logo', 'people'])} class="partner${partner.wide ? ' partner--wide' : ''}" type="button" popovertarget="partner-${partner.id}">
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
          <li><span>${escapeHtml(person.name)}</span> <span class="partner-card__issue">${escapeHtml(issuesText(person.issues))}</span></li>`).join('')}
        </ul>
      </div>`).join('')}`;
}

export async function initPartners() {
  const root = document.querySelector('[data-partners]');
  if (!root) return;
  await renderLive(async () => { setHtml(root, partnersHtml(await loadPartners(), await loadIssues())); bindCards(root); });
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

    card.addEventListener('toggle', (event) => {
      const open = event.newState === 'open';
      button.classList.toggle('is-open', open);
      if (open) place();
      for (const type of ['scroll', 'resize']) (open ? addEventListener : removeEventListener)(type, place, { passive: true });
    });
  }
}
