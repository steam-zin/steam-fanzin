// Loading site data from /data/*.json (written by the build from sadrzaj/ and vijesti/).
// The data is usually already in the page (scripts/render.mjs); otherwise each file is
// fetched once and shared between sections.

import { siteUrl } from './paths.js';
import { inlineJson } from './dom.js';

const cache = new Map();

export function loadJson(name) {
  if (!cache.has(name)) {
    const inline = inlineJson(name);
    const request = inline ? Promise.resolve(inline) : fetch(siteUrl(`data/${name}.json`), { cache: 'no-cache' }).then((response) => {
      if (!response.ok) throw new Error(`Could not load data/${name}.json (${response.status})`);
      return response.json();
    });
    cache.set(name, request);
  }
  return cache.get(name);
}

/** Published news, newest first. */
export async function loadNews() {
  const news = await loadJson('news');
  return sortByDate(news);
}

/** The issues (lib/journal.js) and "Tijek" (lib/phases.js), from the oldest one. */
export const loadIssues   = () => loadJson('issues');
export const loadTimeline = () => loadJson('timeline');
export const loadPartners = () => loadJson('partners');
/** sadrzaj/kategorije.json; only in the editor: on the site every news comes with its categories. */
export const loadCategories = () => loadJson('categories');

/** The editor's preview replaces the published content with the edited one (lib/preview.js). */
export const setData = (name, value) => cache.set(name, Promise.resolve(value));

/** Renders now, and again when the language or (in the editor's preview) the content changes. */
export async function renderLive(render) {
  await render();
  for (const type of ['i18n:change', 'content:change']) document.addEventListener(type, render);
}

export function sortByDate(news) {
  return [...news].sort((a, b) => b.date.localeCompare(a.date));
}
