// The page "O projektu" (sadrzaj/o-projektu.json): a list of sections, each in its own look (blocks.js).

import { loadJson, renderLive } from '../lib/data.js';
import { inLanguage, t } from '../lib/i18n.js';
import { escapeHtml } from '../lib/format.js';
import { addButton, isEditing, languageRow } from '../lib/edit.js';
import { setHtml } from '../lib/dom.js';
import { bindGallery, sectionHtml } from './blocks.js';

/** `versions`: for the editor, what is already translated (languageRow in lib/edit.js) */
export function aboutHtml(about, versions) {
  const { sections } = about;
  return `
  <h1 class="visually-hidden">${escapeHtml(t('hero.ctaAbout'))}</h1>${isEditing() && sections.length ? languageRow(versions) : ''}${sections.map((section) => sectionHtml(section)).join('')}${isEditing() ? `
  <div class="container block-add">${addButton([about, 'sections'])}</div>` : ''}`;
}

export async function initAbout() {
  const root = document.querySelector('[data-about]');
  if (!root) return;
  bindGallery(root);
  await renderLive(async () => {
    const about = await loadJson('about');
    const versions = isEditing() ? await loadJson('versions') : null;
    setHtml(root, inLanguage(versions?.shown, () => aboutHtml(about, versions)));
  });
}
