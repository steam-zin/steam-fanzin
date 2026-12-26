// A box for a text that can have bold and italic words, for the places that are not on the page itself: the strip with
// the translation (platno.js) and the cards (obrazac.js). On the page the same is done by the bar of tekst.js.

import { richText } from '../assets/js/lib/markdown.js';
import { $$ } from './common.js';
import { tr } from './jezik.js';
import { inlineTools, isAllowedInline, pasteInline, toInline } from './tekst.js';

/**
 * → an element with `value` (as it is written in JSON: **bold**, _italic_), like a textarea.
 * changed(value): after every letter; keydown: for the keys that lead out of it.
 */
export function richBox({ value, lang, label, placeholder = '', changed, keydown }) {
  const box = document.createElement('div');
  box.className = 'rich';
  const text = document.createElement('div');
  text.className = 'rich__text';
  text.contentEditable = 'true';
  text.lang = lang;
  text.dataset.placeholder = placeholder;
  text.setAttribute('role', 'textbox');
  text.setAttribute('aria-label', label);
  const tools = document.createElement('div');
  tools.className = 'rich__tools';
  tools.innerHTML = inlineTools();
  box.append(text, tools);

  const mark = () => { for (const button of $$('button', tools)) button.setAttribute('aria-pressed', String(text.contains(getSelection().anchorNode) && document.queryCommandState(button.dataset.write))); };
  const typed = () => {
    if (!text.textContent.trim()) text.replaceChildren();      // browsers leave a <br>, and then it isn't empty
    changed(box.value);
    mark();
  };
  text.addEventListener('focus', () => document.execCommand('styleWithCSS', false, false));
  text.addEventListener('beforeinput', (event) => { if (!isAllowedInline(event.inputType)) event.preventDefault(); });
  text.addEventListener('input', typed);
  text.addEventListener('paste', (event) => { event.preventDefault(); pasteInline(document, event.clipboardData); });
  text.addEventListener('keydown', (event) => keydown?.(event));
  for (const type of ['keyup', 'mouseup', 'focus', 'blur']) text.addEventListener(type, () => setTimeout(mark));
  tools.addEventListener('mousedown', (event) => event.preventDefault());          // the text keeps the cursor
  tools.addEventListener('click', (event) => {
    const button = event.target.closest('button');
    if (!button) return;
    if (document.activeElement !== text) text.focus();
    document.execCommand(button.dataset.write);
    mark();
  });

  Object.defineProperty(box, 'value', { get: () => toInline(text), set: (next) => { text.innerHTML = richText(next); } });
  box.value = value;
  box.focus = () => text.focus();
  return box;
}
