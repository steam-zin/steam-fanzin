// Only inside the editor (/editor/ shows the pages with ?pregled): the editor
// sends the content being edited, and the page shows it with the same code as always, with
// marks that say which value every element shows (lib/edit.js).

import { CONTENT_FILES } from './content.js';
import { setData } from './data.js';
import { markPlaces, startEditing } from './edit.js';
import { applyTranslations, setLanguage, setTexts } from './i18n.js';

const CSS_NAMES = { theme: '--theme', themeDark: '--theme-dark' };

addEventListener('message', async ({ origin, data }) => {
  if (origin !== location.origin || data?.type !== 'content') return;
  const { site, news, labels, lang, open, versions } = data;

  startEditing(labels);
  for (const [name, file] of Object.entries(CONTENT_FILES)) markPlaces(site[name], file);
  for (const item of news) {
    markPlaces(item, `${item.id}.md`);
    for (const category of item.categories) markPlaces(category, `${CONTENT_FILES.categories}/${category.index}`);      // the same one in every news
  }

  for (const [id, name] of Object.entries(CSS_NAMES)) document.documentElement.style.setProperty(name, site.settings.colors[id]);
  for (const [name, value] of Object.entries(site)) setData(name, value);
  setData('news', news);
  setData('versions', versions);
  setTexts(site.texts);
  await setLanguage(lang, { persist: false });
  applyTranslations();
  document.dispatchEvent(new CustomEvent('content:change', { detail: { open } }));
});

parent.postMessage({ type: 'preview-ready' }, location.origin);
