// <site-header page="home|about|news">
// Shared header: logo, navigation, language switch (flags), mobile menu,
// the scroll progress line, the hover scrollbar and the QR window (click the logo).
// Rendered as plain light-DOM HTML, so the global CSS applies to it.

import { getLanguage, setLanguage, t } from '../lib/i18n.js';
import { escapeHtml } from '../lib/format.js';
import { signHtml } from '../lib/dom.js';
import { qrSvg } from '../lib/qr.js';
import { siteUrl, publicPageUrl } from '../lib/paths.js';

// The names are in sadrzaj/tekstovi.json. `href` starting with # points to a section of the home page;
// `onHome` replaces `href` while the visitor is on the home page.
const NAV_ITEMS = [
  { key: 'nav.about',    href: 'about.html', page: 'about' },
  { key: 'nav.news',     href: 'news.html',  page: 'news', onHome: '#vijesti' },
  { key: 'nav.magazine', href: '#casopis' },
  { key: 'nav.partners', href: '#partneri' },
  { key: 'nav.contact',  href: '#kontakt' },   // footer, exists on every page
];

// The flags are in assets/img/flags/<code>.svg
const LANGUAGE_FLAGS = [
  { code: 'hr', name: 'Hrvatski' },
  { code: 'en', name: 'English' },
];

// The name of the journal; it is the same in both languages
export const brandText = () => `
  <span class="brand__text">
    <span class="brand__name">STEAM fanzin</span>
  </span>`;

// The logo of the project: the orange "window" with "Ruđerov prozor u budućnost" in it, never translated.
// `place`: 'zaglavlje' (dark text) or 'podnozje' (white text, on the dark footer).
export const brandLogo = (place = 'zaglavlje') => `<img class="brand__logo" src="${siteUrl(`assets/img/logo-${place}.svg`)}" alt="Ruđerov prozor u budućnost" lang="hr" width="52" height="48" decoding="sync">`;

function navLink(item, page) {
  // Section links point back to the home page from sub-pages (the footer #kontakt exists everywhere).
  // The home page is "./", so the address stays steamfanzin.com, without index.html.
  const target = (page === 'home' && item.onHome) || item.href;
  const href = target.startsWith('#') && page !== 'home' && target !== '#kontakt'
    ? `./${target}`
    : target;
  const current = item.page === page ? ' aria-current="page"' : '';
  return `<a href="${href}"${current}><span data-i18n="${item.key}">${escapeHtml(t(item.key))}</span></a>`;
}

export function headerHtml(page) {
  return `
      <a class="skip-link" href="#main" data-i18n="nav.skip">${escapeHtml(t('nav.skip'))}</a>
      <div class="scroll-progress" aria-hidden="true"><i></i></div>
      <div class="scroll-thumb" aria-hidden="true"><i></i></div>
      <header class="site-header">
        <div class="container site-header__inner">
          <div class="brand">
            <button class="brand__button" type="button" popovertarget="qr-card"
                    aria-label="${escapeHtml(t('qr.title'))}" data-i18n-aria-label="qr.title" title="${escapeHtml(t('qr.title'))}" data-i18n-title="qr.title">
              ${brandLogo()}
            </button>
            <a class="brand__home" href="./">${brandText()}</a>
          </div>

          <nav class="site-nav" id="site-nav" aria-label="${escapeHtml(t('nav.label'))}" data-i18n-aria-label="nav.label">
            <ul>
              ${NAV_ITEMS.map((item) => `<li>${navLink(item, page)}</li>`).join('')}
            </ul>
          </nav>

          <div class="lang-switch" role="group" aria-label="Jezik / Language">
            ${LANGUAGE_FLAGS.map(({ code, name }) => `
            <button type="button" data-lang="${code}" lang="${code}" aria-label="${name}" title="${name}" aria-pressed="${code === 'hr'}">
              <img src="${siteUrl(`assets/img/flags/${code}.svg`)}" alt="" width="24" height="24" decoding="sync">
            </button>`).join('')}
          </div>

          <button class="nav-toggle" type="button" aria-expanded="false" aria-controls="site-nav">
            <span class="nav-toggle__bars" aria-hidden="true"></span>
            <span class="visually-hidden" data-i18n="nav.menu">${escapeHtml(t('nav.menu'))}</span>
          </button>
        </div>
      </header>
      <div class="pop-card qr-card" id="qr-card" popover></div>`;
}

class SiteHeader extends HTMLElement {
  connectedCallback() {
    // Already in the page when it comes from scripts/render.mjs
    if (!this.firstElementChild) this.innerHTML = headerHtml(this.getAttribute('page') ?? '');

    this.header = this.querySelector('.site-header');
    this.toggle = this.querySelector('.nav-toggle');

    this.bindMenu();
    this.bindLanguageSwitch();
    this.bindScroll();
    bindQr(this.querySelector('#qr-card'));
  }

  bindMenu() {
    const setOpen = (open) => {
      this.header.classList.toggle('is-open', open);
      this.toggle.setAttribute('aria-expanded', String(open));
    };
    this.toggle.addEventListener('click', () => setOpen(!this.header.classList.contains('is-open')));
    this.querySelector('.site-nav').addEventListener('click', (event) => {
      if (event.target.closest('a')) setOpen(false);
    });
    document.addEventListener('keydown', (event) => { if (event.key === 'Escape') setOpen(false); });
  }

  bindLanguageSwitch() {
    const buttons = this.querySelectorAll('[data-lang]');
    const update = () => buttons.forEach((button) => {
      button.setAttribute('aria-pressed', String(button.dataset.lang === getLanguage()));
    });
    buttons.forEach((button) => button.addEventListener('click', () => setLanguage(button.dataset.lang)));
    document.addEventListener('i18n:change', update);
    update();
  }

  /** Sticky-header shadow and the progress line that replaces the scrollbar. */
  bindScroll() {
    const bar = this.querySelector('.scroll-progress');
    const track = this.querySelector('.scroll-thumb');
    const thumb = track.firstElementChild;
    const maxScroll = () => document.documentElement.scrollHeight - innerHeight;
    const thumbSize = () => Math.max(40, (innerHeight * innerHeight) / document.documentElement.scrollHeight);

    const update = () => {
      const max = maxScroll();
      const progress = max > 0 ? Math.min(1, scrollY / max) : 0;
      this.header.classList.toggle('is-scrolled', scrollY > 40);
      bar.hidden = track.hidden = max < 40;
      bar.style.setProperty('--progress', `${progress * 100}%`);
      const size = thumbSize();
      thumb.style.height = `${size}px`;
      thumb.style.transform = `translateY(${progress * (innerHeight - size)}px)`;
    };
    addEventListener('scroll', () => {
      update();
      document.documentElement.classList.remove('at-section');   // set in the page head, see scripts/render.mjs
    }, { passive: true });
    addEventListener('resize', update);
    new ResizeObserver(update).observe(document.body);
    update();
    this.bindScrollThumb(track, thumb, maxScroll, thumbSize);
  }

  // The page has no scrollbar; a thin thumb appears when the mouse is at the right
  // edge of the window. Drag it, or click the track to jump to that part of the page.
  bindScrollThumb(track, thumb, maxScroll, thumbSize) {
    const pxPerPx = () => maxScroll() / (innerHeight - thumbSize());   // page pixels per thumb pixel
    let drag = null;

    thumb.addEventListener('pointerdown', (event) => {
      if (event.button !== 0) return;
      event.preventDefault();   // no text selection while dragging
      thumb.setPointerCapture(event.pointerId);
      drag = { y: event.clientY, scroll: scrollY };
      track.classList.add('is-dragging');
    });
    thumb.addEventListener('pointermove', (event) => {
      if (!drag) return;
      scrollTo({ top: drag.scroll + (event.clientY - drag.y) * pxPerPx(), behavior: 'instant' });
    });
    const stop = () => { drag = null; track.classList.remove('is-dragging'); };
    thumb.addEventListener('pointerup', stop);
    thumb.addEventListener('pointercancel', stop);

    track.addEventListener('pointerdown', (event) => {
      if (event.target !== track || event.button !== 0) return;
      event.preventDefault();
      scrollTo({ top: (event.clientY - thumbSize() / 2) * pxPerPx(), behavior: 'smooth' });
    });
  }
}

customElements.define('site-header', SiteHeader);


// ---------- QR window ---------------------------------------------------------
// QR code with the public address of this page: scan it with a phone, share it,
// copy the link or save the code as an image. The same card as for the partners;
// the browser opens and closes it (popover attribute).

function bindQr(card) {
  card.addEventListener('beforetoggle', (event) => {
    if (event.newState !== 'open') return;
    const address = publicPageUrl();
    const text = (key) => escapeHtml(t(key));
    const label = (key) => `<span data-i18n="${key}">${text(key)}</span>`;
    card.innerHTML = `
      <button class="icon-btn pop-card__close" type="button" popovertarget="qr-card" popovertargetaction="hide" aria-label="${text('article.close')}">${signHtml('close')}</button>
      <h2 data-i18n="qr.title">${text('qr.title')}</h2>
      <p class="pop-card__note">${escapeHtml(address.replace(/^https:\/\//, '').replace(/\/$/, ''))}</p>
      ${qrSvg(address)}
      <div class="qr-card__buttons">
        ${navigator.share ? `<button class="btn btn--secondary btn--small" type="button" data-action="share">${label('qr.share')}</button>` : ''}
        <button class="btn btn--secondary btn--small" type="button" data-action="copy">${label('qr.copy')}</button>
        <button class="btn btn--secondary btn--small" type="button" data-action="save">${label('qr.save')}</button>
      </div>`;
  });

  card.addEventListener('click', async (event) => {
    const button = event.target.closest('[data-action]');
    const address = publicPageUrl();
    switch (button?.dataset.action) {
      case 'share': return navigator.share({ title: document.title, url: address }).catch(() => {});
      case 'copy':
        try {
          await navigator.clipboard.writeText(address);
          button.firstElementChild.textContent = t('qr.copied');
          setTimeout(() => { button.firstElementChild.textContent = t('qr.copy'); }, 2500);
        } catch { prompt(t('qr.copy'), address); }
        return;
      case 'save': {
        const link = document.createElement('a');
        link.href = URL.createObjectURL(new Blob([qrSvg(address)], { type: 'image/svg+xml' }));
        link.download = 'steam-fanzin-qr.svg';
        link.click();
        setTimeout(() => URL.revokeObjectURL(link.href), 5000);
      }
    }
  });
}
