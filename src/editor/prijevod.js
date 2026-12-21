// Automatic translation with the free address of Google Translate (no key, no server of ours).
// It is not an official service and may stop answering; then the text is translated by hand.
// Names of institutions, of the journal and of papers, books… are never translated (imena.js).

import { namesIn } from './imena.js';
import { tr } from './jezik.js';

const ADDRESS = 'https://translate.googleapis.com/translate_a/t?client=gtx&format=html';
const BATCH = 4000;                        // characters in one request

async function request(texts, from, to) {
  // It sometimes refuses a request and takes the same one a moment later
  for (const pause of [0, 700, 2000]) {
    if (pause) await new Promise((resolve) => { setTimeout(resolve, pause); });
    try {
      const body = new URLSearchParams(texts.map((text) => ['q', text]));
      const response = await fetch(`${ADDRESS}&sl=${from}&tl=${to}`, { method: 'POST', body, signal: AbortSignal.timeout(20_000) });
      const translated = response.ok ? await response.json() : null;
      if (Array.isArray(translated) && translated.length === texts.length) return translated;
    } catch (error) { if (error.name === 'TimeoutError') break; }
  }
  throw new Error(tr('Automatski prijevod trenutačno ne radi. Pokušajte poslije ili prevedite sami.'));
}

function protect(root, names) {
  const texts = [];
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) texts.push(walker.currentNode);
  for (const node of texts) {
    const text = node.nodeValue;
    let last = 0;
    const parts = [];
    for (const [start, end, name] of namesIn(text, names)) {
      const span = Object.assign(document.createElement('span'), { className: 'notranslate', textContent: name });
      parts.push(text.slice(last, start), span);
      last = end;
    }
    if (parts.length) node.replaceWith(...parts, text.slice(last));
  }
}

/** The service puts spaces around links and bold words; they go where the original has none. */
function closeGaps(root, source) {
  for (const element of root.querySelectorAll('[data-n]')) {
    const original = source.querySelector(`[data-n="${element.dataset.n}"]`);
    const { previousSibling: before, nextSibling: after } = element;
    const tight = (text) => !!text && !/^\s|^$/.test(text);
    if (before?.nodeType === Node.TEXT_NODE && /\S$/.test(original?.previousSibling?.nodeValue ?? '')) before.nodeValue = before.nodeValue.replace(/([([„“"'])\s+$/, '$1');
    if (after?.nodeType === Node.TEXT_NODE && tight(original?.nextSibling?.nodeValue)) after.nodeValue = after.nodeValue.replace(/^\s+(?=[.,;:!?)\]”“"'…])/, '');
    if (element.nodeName === 'BR' && after?.nodeType === Node.TEXT_NODE) after.nodeValue = after.nodeValue.trimStart();
  }
  for (const name of root.querySelectorAll('.notranslate')) name.replaceWith(name.textContent);
  for (const element of root.querySelectorAll('[data-n]')) element.removeAttribute('data-n');
  root.normalize();
}

/** Translates the content of the elements in place. They keep their links, bold words and line breaks. */
export async function translateElements(elements, { from = 'hr', to = 'en', ...names } = {}) {
  const jobs = elements.filter((element) => element.textContent.trim()).map((element) => {
    protect(element, names);
    element.querySelectorAll('*').forEach((part, n) => { part.dataset.n = n; });
    return { element, html: element.innerHTML };
  });
  const batches = [];
  for (const job of jobs) {
    const last = batches.at(-1);
    if (last && last.size + job.html.length < BATCH) { last.jobs.push(job); last.size += job.html.length; } else batches.push({ jobs: [job], size: job.html.length });
  }
  await Promise.all(batches.map(async (batch) => {
    const translated = await request(batch.jobs.map(({ html }) => html), from, to);
    batch.jobs.forEach(({ element }, i) => {
      const result = new DOMParser().parseFromString(`<body>${translated[i]}`, 'text/html').body;
      closeGaps(result, element);
      element.replaceChildren(...result.childNodes);
    });
  }));
}

/** "Broj 3" ↔ "Issue 3": the service would write "Number 3". */
export function translatedName(text, to) {
  const [, number] = text.trim().match(/^(?:Broj|Issue) (\d+)\.?$/i) ?? [];
  return number && `${to === 'en' ? 'Issue' : 'Broj'} ${number}`;
}

/** Plain texts → their translations, in the same order. */
export async function translateTexts(texts, options) {
  const elements = texts.map((text) => Object.assign(document.createElement('p'), { textContent: text }));
  await translateElements(elements, options);
  return elements.map((element) => quotes(element.textContent.replace(/\s+/g, ' ').trim(), options.to));
}

/** "word" → “word”, in Croatian „word” */
export const quotes = (text, language = 'en') => text.replace(/["“„]([^"“”„\n]*)["”“]/g, language === 'en' ? '“$1”' : '„$1”');
