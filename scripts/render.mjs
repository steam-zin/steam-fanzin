// Fills in the public pages before they reach the browser: all texts and sections are
// written into the HTML with the same templates the browser uses. Without this the page first shows up empty, then fills in and jumps.
//
// Used by build.mjs and dev.mjs. From the command line it prints one page:
//   node scripts/render.mjs index.html

import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { ROOT } from './content.mjs';
import { collectNews } from './news.mjs';
import { PUBLIC_ROOT } from '../src/assets/js/lib/paths.js';

const SRC = path.join(ROOT, 'src');
const JS = path.join(SRC, 'assets', 'js');

export const PAGES = ['index.html', 'about.html', 'news.html', 'article.html'];

// The templates are browser modules; this is the little they need to load in Node
globalThis.HTMLElement ??= class {};
globalThis.customElements ??= { define() {} };
globalThis.location ??= new URL(PUBLIC_ROOT);
globalThis.matchMedia ??= () => ({ matches: false });
globalThis.window ??= globalThis;

const load = (file) => import(pathToFileURL(path.join(JS, file)));

/** Puts `content` into the element that has the attribute `attribute`. */
function fill(html, attribute, content, { hidden } = {}) {
  const pattern = new RegExp(`(<([\\w-]+)\\b[^>]*\\s${attribute}(?=[\\s>=])[^>]*>)[\\s\\S]*?(</\\2>)`);
  if (!pattern.test(html)) throw new Error(`render.mjs: no element with ${attribute}`);
  return html.replace(pattern, (_, open, tag, close) => {
    let start = open;
    if (hidden !== undefined) {
      start = start.replace(/\shidden(?=[\s>])/, '');
      if (hidden) start = start.replace(/>$/, ' hidden>');
    }
    return start + content + close;
  });
}

/** All modules main.js needs, so the browser asks for them at once instead of one after another. */
async function modules(entry = 'main.js', found = new Set()) {
  if (found.has(entry)) return found;
  found.add(entry);
  const code = await readFile(path.join(JS, entry), 'utf8');
  for (const [, file] of code.matchAll(/^import\s[^;]*?['"](\.[^'"]+)['"]/gm)) {
    await modules(path.posix.join(path.posix.dirname(entry), file), found);
  }
  return found;
}

// Known before the first frame: the page opens at a section (the header is then white
// from the start), or in English (the text stays hidden until it is translated).
const HEAD_SCRIPT = `<script>(function(c){if(location.hash)c.add('at-section');try{if((new URLSearchParams(location.search).get('lang')||localStorage.getItem('steamfanzin:lang'))==='en')c.add('is-translating')}catch(e){}})(document.documentElement.classList)</script>`;

const jsonTag = (name, data) => `<script type="application/json" data-json="${name}">${JSON.stringify(data).replaceAll('<', '\\u003c')}</script>`;

/** Texts marked with data-i18n and data-i18n-<attribute>, in Croatian. */
function fillTexts(html, t, richText, escapeHtml) {
  return html
    .replace(/(<([\w-]+)\b[^>]*\sdata-i18n="([\w.]+)"[^>]*>)(<\/\2>)/g, (_, open, tag, key, close) => open + richText(t(key)) + close)
    .replace(/\sdata-i18n-([a-z-]+)="([\w.]+)"/g, (mark, attribute, key) => ` ${attribute}="${escapeHtml(t(key))}"${mark}`);
}

/**
 * What a link to the page shows where it is shared (WhatsApp, Facebook…). Those read the page without running it,
 * so this is written into every page here. The picture is the first screen's illustration with the logo.
 */
function shareTags(description) {
  const tag = (property, content) => `<meta property="${property}" content="${content}">`;
  return [
    tag('og:type', 'website'),
    tag('og:site_name', 'STEAM fanzin'),
    tag('og:title', 'STEAM fanzin'),
    tag('og:description', description),
    tag('og:image', `${PUBLIC_ROOT}assets/img/dijeljenje.jpg`),
    tag('og:image:type', 'image/jpeg'),
    tag('og:image:width', '1200'),
    tag('og:image:height', '630'),
    tag('og:image:alt', 'STEAM fanzin'),
    tag('og:locale', 'hr_HR'),
    '<meta name="twitter:card" content="summary_large_image">',
  ].join('\n  ');
}

/** @returns the page as HTML. `news` and `site`: see collectNews(). */
export async function renderPage(page, { news, site }) {
  let html = await readFile(path.join(SRC, page), 'utf8');

  const [{ headerHtml }, { footerHtml }, { sortByDate }, { SITE_ROOT }, { setTexts, t, richText }, { escapeHtml }] = await Promise.all([
    load('components/site-header.js'), load('components/site-footer.js'), load('lib/data.js'), load('lib/paths.js'), load('lib/i18n.js'), load('lib/format.js'),
  ]);
  setTexts(site.texts);
  html = fillTexts(html, t, richText, escapeHtml)
    .replace(/<meta name="description" content="([^"]*)"[^>]*>/, (meta, description) => `${meta}\n  ${shareTags(description)}`);

  const latest = sortByDate(news);
  const { issues, timeline, quotes, partners, brief, goals } = site;
  const json = { texts: site.texts, settings: site.settings };

  html = html.replace(/(<site-header page="([\w-]*)">)(<\/site-header>)/, (_, open, name, close) => open + headerHtml(name) + close)
    .replace(/(<site-footer>)(<\/site-footer>)/, (_, open, close) => open + footerHtml(site.settings) + close);

  if (page === 'index.html') {
    const [{ issuesHtml }, { activitiesHtml }, { latestNewsHtml, leadOf, LATEST }, { numbersHtml }, { quotesHtml }, { partnersHtml }, { briefHtml }, { goalsHtml }] = await Promise.all([
      load('sections/issues.js'), load('sections/activities.js'), load('sections/news.js'), load('sections/numbers.js'),
      load('sections/quotes.js'), load('sections/partners.js'), load('sections/about.js'), load('sections/goals.js'),
    ]);
    Object.assign(json, { issues, timeline, quotes, partners, brief, goals });
    const shown = new Set(latest.slice(0, LATEST).map(({ id }) => id));
    json.news = news.map(({ sections, gallery, ...item }) => ({ ...item, summary: shown.has(item.id) ? leadOf({ ...item, sections }) : null }));      // the home page needs only what is on the cards
    html = fill(html, 'data-brief', briefHtml(brief));
    html = fill(html, 'data-goals', goalsHtml(goals));
    html = fill(html, 'data-issues', issuesHtml(issues));
    html = fill(html, 'data-activities', activitiesHtml(timeline, null, latest));
    html = fill(html, 'data-latest-news', latestNewsHtml(latest));
    html = fill(html, 'data-numbers', numbersHtml(issues, partners));
    html = fill(html, 'data-quotes', quotesHtml(quotes));
    html = fill(html, 'data-partners', partnersHtml(partners));
  }

  if (page === 'about.html') {
    const { aboutHtml } = await load('sections/about.js');
    json.about = site.about;
    html = fill(html, 'data-about', aboutHtml(site.about));
  }

  if (page === 'news.html') {
    const { archiveState, archiveParts } = await load('sections/news.js');
    json.timeline = timeline;
    json.news = news;
    const parts = archiveParts(latest, timeline, archiveState(new URLSearchParams()));
    html = fill(html, 'data-filter-chips', parts.chips);
    html = fill(html, 'data-year', parts.years);
    html = fill(html, 'data-phase', parts.phases);
    html = html.replace(/<label class="select select--phase">(?=(?:(?!<\/label>)[\s\S])*data-phase)/, (tag) => (parts.hidePhases ? tag.replace('>', ' hidden>') : tag));
    html = fill(html, 'data-featured', parts.featured, { hidden: !parts.featured });
    html = fill(html, 'data-grid', parts.grid);
    html = fill(html, 'data-count-label', parts.counter, { hidden: parts.hideCounter });
    html = html.replace(/(<button[^>]*data-load-more)( hidden)?/, (_, open) => open + (parts.hideMore ? ' hidden' : ''));
  }

  if (page === 'article.html') {
    json.timeline = timeline;
    json.news = news;
  }

  const preloads = [...await modules()].map((file) => `<link rel="modulepreload" href="assets/js/${file}">`).join('\n  ');
  return html
    .replaceAll(SITE_ROOT.href, '')                          // file:///…/src/ → addresses relative to the page
    .replace('</head>', `  ${HEAD_SCRIPT}\n  ${preloads}\n</head>`)
    .replace('</body>', `${Object.entries(json).map(([name, data]) => jsonTag(name, data)).join('\n')}\n</body>`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.stdout.write(await renderPage(process.argv[2] ?? 'index.html', await collectNews()));
}
