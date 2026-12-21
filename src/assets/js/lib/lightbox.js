// Full-screen viewer for photos and illustrations, with arrows and keyboard.

import { t } from './i18n.js';
import { escapeHtml } from './format.js';
import { signHtml } from './dom.js';

let dialog;
let items = [];
let index = 0;

function show(next) {
  index = (next + items.length) % items.length;
  const { src, caption = '' } = items[index];
  const image = dialog.querySelector('img');
  image.src = src;
  image.alt = caption;
  dialog.querySelector('.lightbox__count').textContent = [caption, `${index + 1} / ${items.length}`].filter(Boolean).join(' · ');
}

function create() {
  dialog = document.createElement('dialog');
  dialog.className = 'lightbox';
  document.body.append(dialog);
  dialog.addEventListener('click', (event) => {
    const action = event.target.closest('[data-action]')?.dataset.action;
    if (action === 'close' || event.target === dialog) dialog.close();
    if (action === 'prev') show(index - 1);
    if (action === 'next') show(index + 1);
  });
  dialog.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowLeft') show(index - 1);
    if (event.key === 'ArrowRight') show(index + 1);
  });
}

/** list: [{ src, caption }] */
export function openLightbox(list, start = 0) {
  if (!dialog) create();
  const button = (action, sign, label) => `<button class="lightbox__btn lightbox__btn--${action}" type="button" data-action="${action}" aria-label="${escapeHtml(label)}">${signHtml(sign)}</button>`;
  dialog.innerHTML = `
      <img alt="">
      ${button('close', 'close', t('article.close'))}
      ${list.length > 1 ? button('prev', 'left', t('article.prev')) + button('next', 'right', t('article.next')) : ''}
      <p class="lightbox__count"></p>`;
  items = list;
  show(start);
  dialog.showModal();
}
