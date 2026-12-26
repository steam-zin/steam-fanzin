// Pages arrive already filled in (scripts/render.mjs), so the first render in the
// browser usually produces the same HTML. Replacing it anyway would make the images
// and text blink, so the content is touched only when it is really different.

import { isEditing } from './edit.js';
import { SITE_ROOT } from './paths.js';

const SIGNS = {
  close: 'm3.5 3.5 11 11M14.5 3.5l-11 11',
  up: 'M9 15V3M4 8l5-5 5 5', down: 'M9 3v12M4 10l5 5 5-5', left: 'M15 9H3M8 4 3 9l5 5', right: 'M3 9h12M10 4l5 5-5 5',
  more: 'm4 6.5 5 5 5-5', less: 'm4 11.5 5-5 5 5',
  edit: 'm11.5 3.5 3 3L6.5 14.5l-3.5.5.5-3.5z',
  part: 'M5 1.5v11.5h11.5M1.5 5h11.5v11.5',
};
/** The sign on a button; drawn, because a letter is never exactly in the middle of it. */
export const signHtml = (name) => `<svg viewBox="0 0 18 18" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${SIGNS[name]}"/></svg>`;

const normalise = (html) => html.replaceAll(SITE_ROOT.href, '');

export function setHtml(element, html) {
  const template = document.createElement('template');
  template.innerHTML = html;
  if (normalise(template.innerHTML) === normalise(element.innerHTML)) return;
  if (isEditing()) morph(element, template.content);
  else element.replaceChildren(template.content);
}

/** In the editor only what is different changes, so after every edit the rest of the page stays still; a text that is being typed isn't touched. */
function morph(element, wanted) {
  const old = [...element.childNodes];
  const next = [...wanted.childNodes];
  next.forEach((node, i) => {
    if (!old[i]) element.append(node);
    else if (old[i].nodeName !== node.nodeName) old[i].replaceWith(node);
    else if (node.nodeType !== Node.ELEMENT_NODE) { if (old[i].nodeValue !== node.nodeValue) old[i].nodeValue = node.nodeValue; }
    else if (!old[i].classList.contains('is-typing')) {
      for (const { name } of [...old[i].attributes]) if (!node.hasAttribute(name)) old[i].removeAttribute(name);
      for (const { name, value } of node.attributes) if (normalise(old[i].getAttribute(name) ?? '\0') !== normalise(value)) old[i].setAttribute(name, value);
      morph(old[i], node);
    }
  });
  old.slice(next.length).forEach((node) => node.remove());
}

/** JSON written into the page by scripts/render.mjs, or null. */
export function inlineJson(name) {
  const element = globalThis.document?.querySelector?.(`script[data-json="${name}"]`);
  return element ? JSON.parse(element.textContent) : null;
}
