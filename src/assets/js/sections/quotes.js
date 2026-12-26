// Quotes carousel (sadrzaj/citati.json).

import { loadJson, renderLive } from '../lib/data.js';
import { t, localize, richText } from '../lib/i18n.js';
import { escapeHtml } from '../lib/format.js';
import { addButton, edit, isEditing, listItem } from '../lib/edit.js';
import { setHtml, signHtml } from '../lib/dom.js';

const INTERVAL = 9000;
const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// Drawn, so the arrows are exactly in the middle of the button

export function quotesHtml(quotes, current = 0) {
  const slides = quotes.map((quote, i) => `
        <figure class="quote"${listItem(quote)}${i === current ? '' : ' hidden'}>
          <blockquote><p${edit([quote, 'text'])}>${richText(localize(quote.text))}</p></blockquote>
          <figcaption><strong${edit([quote, 'author'])}>${escapeHtml(localize(quote.author))}</strong><span${edit([quote, 'source'])}>${escapeHtml(localize(quote.source))}</span></figcaption>
        </figure>`).join('');
  const add = addButton([quotes, '']);
  if (quotes.length < 2) return slides + add;
  const name = escapeHtml(t('quotes.goTo'));
  return `${slides}
        <div class="quotes__controls">
          <button class="icon-btn" type="button" data-step="-1" aria-label="${escapeHtml(t('quotes.previous'))}">${signHtml('left')}</button>
          <div class="quotes__dots">${quotes.map((_, i) => `<button type="button" data-index="${i}" aria-label="${name} ${i + 1}" aria-current="${i === current}"></button>`).join('')}</div>
          <button class="icon-btn" type="button" data-step="1" aria-label="${escapeHtml(t('quotes.next'))}">${signHtml('right')}</button>
          ${add}
        </div>`;
}

export async function initQuotes() {
  const root = document.querySelector('[data-quotes]');
  if (!root) return;

  let index = 0;
  let timer;
  const count = () => root.querySelectorAll('.quote').length;
  await renderLive(async () => {
    const quotes = await loadJson('quotes');
    index = Math.max(0, Math.min(index, quotes.length - 1));
    setHtml(root, quotesHtml(quotes, index));
  });

  const show = (next) => {
    index = (next + count()) % count();
    root.querySelectorAll('.quote').forEach((slide, i) => { slide.hidden = i !== index; });
    root.querySelectorAll('[data-index]').forEach((dot, i) => dot.setAttribute('aria-current', String(i === index)));
  };

  const restart = () => {
    clearInterval(timer);
    if (!prefersReducedMotion && count() > 1) timer = setInterval(() => { if (!isEditing()) show(index + 1); }, INTERVAL);
  };

  root.addEventListener('click', (event) => {
    const button = event.target.closest('button');
    if (!button) return;
    if (button.dataset.step) show(index + Number(button.dataset.step));
    if (button.dataset.index) show(Number(button.dataset.index));
    restart();
  });

  // Pause while the visitor is reading / hovering
  root.addEventListener('pointerenter', () => clearInterval(timer));
  root.addEventListener('pointerleave', restart);
  root.addEventListener('focusin', () => clearInterval(timer));

  restart();
}
