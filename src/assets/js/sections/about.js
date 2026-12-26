// The page "O projektu" (sadrzaj/o-projektu.json): a list of sections, each in its own look (blocks.js),
// and "Ukratko o projektu" on the home page (sadrzaj/ukratko.json): one of them, a short text with a photo.

import { loadJson, renderLive } from '../lib/data.js';
import { inLanguage, localize, richText, t } from '../lib/i18n.js';
import { escapeHtml } from '../lib/format.js';
import { addButton, edit, isEditing, languageRow } from '../lib/edit.js';
import { setHtml } from '../lib/dom.js';
import { bindGallery, sectionHtml } from './blocks.js';

/** `versions`: for the editor, what is already translated (languageRow in lib/edit.js) */
export function aboutHtml(about, versions) {
  const { sections } = about;
  return `
  <h1 class="visually-hidden">${escapeHtml(t('nav.about'))}</h1>${isEditing() && sections.length ? languageRow(versions) : ''}${sections.map((section) => sectionHtml(section)).join('')}${isEditing() ? `
  <div class="container block-add">${addButton([about, 'sections'])}</div>` : ''}`;
}

/** Like the rest of the home page it is translated text by text, so it is one paragraph. */
export const briefHtml = (brief) => (!brief.sections.length ? addButton([brief, 'sections']) : brief.sections.map((section) => sectionHtml(section, 'brief', {
  title: '',
  text: `<p class="lead"${edit([section, 'text'])}>${richText(localize(section.text))}</p>`,
})).join(''));

export async function initBrief() {
  const root = document.querySelector('[data-brief]');
  if (root) await renderLive(async () => setHtml(root, briefHtml(await loadJson('brief'))));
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
