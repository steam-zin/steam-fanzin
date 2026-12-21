// <site-footer>
// Shared footer: funding statement, contact, links and social networks.

import { brandLogo, brandText } from './site-header.js';
import { loadJson } from '../lib/data.js';
import { setHtml } from '../lib/dom.js';
import { addButton, edit, isEditing, linkMark, listItem, tell } from '../lib/edit.js';
import { t, richText } from '../lib/i18n.js';
import { escapeHtml } from '../lib/format.js';
import { HILLS } from '../lib/hills.js';
import { siteUrl } from '../lib/paths.js';

/** `settings`: sadrzaj/postavke.json */
export function footerHtml(settings) {
    const { contact, social: links = [] } = settings;
    const text = (key) => richText(t(key));
    const hasContact = contact.emails?.length || contact.name || contact.address;
    const social = links.length || isEditing()
      ? `<div>
           <h2 data-i18n="footer.follow">${text('footer.follow')}</h2>
           <ul>${links.map((link) => `<li${listItem(link)}><a href="${escapeHtml(link.href)}" rel="noopener"${edit([link, 'label'])}${linkMark([link, 'href'])}>${escapeHtml(link.label)}</a></li>`).join('')}</ul>
           ${addButton([settings, 'social'])}
         </div>`
      : '';

    return `
      <footer class="site-footer" id="kontakt">
        <div class="hills" aria-hidden="true">
          <svg class="hills__layers" viewBox="0 0 1440 260" preserveAspectRatio="none">
            ${HILLS}
          </svg>
        </div>
        <div class="site-footer__body">
          <div class="funding-bar">
            <div class="container funding-bar__inner">
              <span class="funding-bar__logo" aria-hidden="true">
                <img src="${siteUrl('assets/img/partners/mzom.jpg')}" alt="">
              </span>
              <p data-i18n="footer.funding">${text('footer.funding')}</p>
            </div>
          </div>

        <div class="container">
          <div class="site-footer__top">
            <div>
              <div class="brand">${brandLogo('podnozje')}${brandText()}</div>
            </div>

            <div>
              <h2 data-i18n="footer.contact">${text('footer.contact')}</h2>
              ${hasContact || !isEditing() ? `<address${edit([contact, 'emails', 'name', 'address'])}>
                <p>${(contact.emails ?? []).map((email) => `<a href="mailto:${escapeHtml(email)}">${escapeHtml(email)}</a>`).join('<br>')}</p>
                <p>${escapeHtml(contact.name)}<br>${escapeHtml(contact.address)}</p>
              </address>` : `<button type="button" class="edit-add"${edit([contact, 'emails', 'name', 'address'])}>＋ ${tell('Kontakt')}</button>`}
            </div>

            <div>
              <h2 data-i18n="footer.links">${text('footer.links')}</h2>
              <ul>
                <li><a href="about.html" data-i18n="footer.aboutLink">${text('footer.aboutLink')}</a></li>
                <li><a href="news.html" data-i18n="footer.news">${text('footer.news')}</a></li>
                <li><a href="index.html#casopis" data-i18n="footer.magazine">${text('footer.magazine')}</a></li>
                ${contact.website || isEditing() ? `<li><a href="${escapeHtml(contact.website)}" rel="noopener" data-i18n="footer.school"${linkMark([contact, 'website'])}>${text('footer.school')}</a></li>` : ''}
              </ul>
            </div>

            ${social}
          </div>
        </div>
        </div>
      </footer>`;
}

class SiteFooter extends HTMLElement {
  connectedCallback() {
    const render = async () => setHtml(this, footerHtml(await loadJson('settings')));
    // Already in the page when it comes from scripts/render.mjs
    if (!this.firstElementChild) render();
    document.addEventListener('content:change', render);
  }
}

customElements.define('site-footer', SiteFooter);
