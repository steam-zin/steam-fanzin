// Entry point for all public pages.
// Each init function looks for its own element and does nothing if the
// current page doesn't have it, so the same script works on every page.

import './components/site-header.js';
import './components/site-footer.js';

import { signHtml } from './lib/dom.js';
import { initI18n, t } from './lib/i18n.js';
import { initActivities } from './sections/activities.js';
import { initLatestNews, initNewsArchive, initArticle } from './sections/news.js';
import { initIssues } from './sections/issues.js';
import { initNumbers } from './sections/numbers.js';
import { initQuotes } from './sections/quotes.js';
import { initPartners } from './sections/partners.js';
import { initGoals } from './sections/goals.js';
import { initAbout, initBrief } from './sections/about.js';
import { initStage } from './sections/stage.js';

/** What the editor has to say once it is finished and this page opens (src/editor/editor.js). */
function showMessage() {
  let message;
  try { message = sessionStorage.getItem('steamfanzin:poruka'); sessionStorage.removeItem('steamfanzin:poruka'); } catch { /* storage blocked */ }
  if (!message) return;
  const box = document.createElement('div');
  box.className = 'message';
  box.setAttribute('role', 'status');
  box.innerHTML = `<p></p><button class="icon-btn" type="button" aria-label="${t('article.close')}">${signHtml('close')}</button>`;
  box.firstElementChild.textContent = message;
  box.lastElementChild.addEventListener('click', () => box.remove());
  document.body.append(box);
}

await initI18n();

const sections = [
  initBrief,
  initGoals,
  initAbout,
  initActivities,
  initLatestNews,
  initNewsArchive,
  initArticle,
  initIssues,
  initNumbers,
  initQuotes,
  initPartners,
  initStage,
];

// Links on the page glide to their section, but a page that opens at a section must be there
// at once. Gliding is therefore switched on with the first click or key (see base.css).
const glide = () => document.documentElement.classList.add('smooth-scroll');
for (const type of ['pointerdown', 'keydown']) addEventListener(type, glide, { once: true, capture: true });

// If the content was changed on loading (another language, filters), the section the address
// points to may have moved: go there again, unless the visitor has already started scrolling.
let userScrolled = false;
const markScrolled = () => { userScrolled = true; };
for (const type of ['wheel', 'touchmove', 'keydown', 'mousedown']) addEventListener(type, markScrolled, { once: true, passive: true });

const loading = sections.map((init) =>
  // One failing section must not break the others
  Promise.resolve().then(init).catch((error) => console.error(`${init.name} failed:`, error)));

Promise.all(loading).then(() => {
  document.documentElement.classList.remove('is-translating');
  const target = location.hash && document.getElementById(decodeURIComponent(location.hash.slice(1)));
  if (target && !userScrolled) target.scrollIntoView({ behavior: 'instant' });
  // Shown inside the editor (/editor/): the content comes from there
  if (parent !== window && new URLSearchParams(location.search).has('pregled')) import('./lib/preview.js');
  else showMessage();
});
