// The news format: every news item is a folder in `vijesti/`, named by its id:
// the date plus a short random code made by the editor ("2026-11-04-k3f9q2xa").
// The folder name is also the address of the news. It holds the text and the photos:
//
//   vijesti/
//     2026-11-04-k3f9q2xa/
//       vijest.md
//       naslovna.jpg              (the names may be any; the editor calls a picture by a code made from
//       foto-1.jpg …               the file itself, "k3f9q2xa7b.jpg", so two different ones never clash)
//       prezentacija.pdf …
//
// vijest.md:
//
//   ---
//   naslov: "Počele su radionice informacijske pismenosti"
//   datum: 2026-11-04
//   kategorija: Časopis            (from sadrzaj/kategorije.json; more of them: ["Časopis", "Radionica"])
//   faza: "Broj 3 2026./2027.: Informacijska pismenost"   (optional, for category Časopis: from "Tijek", see phases.js)
//   sazetak: "Jedna do dvije rečenice."      (optional, only on the card; without it the card shows the beginning of the text)
//   slika: naslovna.jpg            (only on the card in the block of news)
//   dio_slike: "50% 30% 1.6"       (optional: which part of the photo is seen on the card, and how much larger; chosen in the editor)
//   galerija: ["1.jpg", "2.jpg"]
//   dokumenti: [{"datoteka": "prezentacija.pdf", "naziv": "Prezentacija s radionice"}]
//   autor: "Maja Medenjak"
//   naslov_en: "…"                 (optional English: naslov_en, sazetak_en)
//   odjeljci:                      (the text: sections as on the page "O projektu", see sections/blocks.js; the lines under it begin with spaces)
//     [
//       { "template": "text", "title": { "hr": "", "en": "" }, "text": { "hr": "Tekst vijesti…", "en": "…" } },
//       { "template": "photo-right", "title": …, "text": …, "photo": "foto-1.jpg", "caption": { "hr": "…", "en": "…" }, "photoSize": 45 }
//     ]                          (photoSize, optional: how wide the photo is, in % of the section; chosen in the editor)
//   ---
//
// A news that was removed in the editor comes as a file with nothing but `obrisano: da`: it goes over the
// old one, the build leaves such a news out, and scripts/obrisane.mjs removes its folder.
//
// Used by the build script (Node) and by the editor (browser),
// so both read and write exactly the same format.

export const NEWS_FILE = 'vijest.md';
export const MAGAZINE_CATEGORY = 'casopis';   // the category that has magazine phases

/** The colours offered for a category in the editor: first the five of STEAM (theme.css). */
export const CATEGORY_COLORS = ['#12a08a', '#2f6bea', '#ef6a32', '#c93d90', '#d09400', '#7b52d3', '#4f9a3a', '#28a3d4', '#8c5a3a', '#6c7a78'];

const YES = ['da', 'yes', 'true', '1'];

/** "Izašao je 2. broj!" → "izasao-je-2-broj" */
export function slugify(text, max = 60) {
  const croatian = { č: 'c', ć: 'c', đ: 'dj', š: 's', ž: 'z' };
  const slug = String(text ?? '')
    .toLowerCase()
    .replace(/[čćđšž]/g, (char) => croatian[char])
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  if (slug.length <= max) return slug;
  const cut = slug.slice(0, max + 1).lastIndexOf('-');
  return slug.slice(0, cut > max / 2 ? cut : max).replace(/-[a-z0-9]?$/, '').replace(/-+$/, '');
}

/** "Događanje" → "dogadjanje" */
export const categoryId = (name) => slugify(name, 40);

/** For a category without a chosen colour: always the same one. */
export function automaticColor(id) {
  const sum = [...String(id)].reduce((total, char) => total + char.charCodeAt(0), 0);
  return CATEGORY_COLORS[sum % 5];
}

/** The name a news has its category by: the Croatian one; in the editor the English one until the Croatian is written. */
export const categoryKey = ({ name }) => name.hr || name.en || '';
/** Is this category ({ name: { hr, en }, color } from sadrzaj/kategorije.json) the one with this name? */
export const isCategory = (name) => (category) => categoryId(categoryKey(category)) === categoryId(name);

/** Categories of a news with their names and colours: [{ id, hr, en, color }]. One that isn't in the list keeps what is in the news. */
export const withCategories = (categories, list) => categories.map(({ id, hr, en }) => {
  const known = list.find(isCategory(hr));
  return known ? { id, ...known.name, color: known.color } : { id, hr, en, color: automaticColor(id) };
});

/** School year of a date: September starts a new year. "2026-11-04" → "2026./2027." */
export function schoolYearOf(isoDate) {
  const [year, month] = String(isoDate).split('-').map(Number);
  const start = month >= 9 ? year : year - 1;
  return `${start}./${start + 1}.`;
}
export const thisSchoolYear = () => schoolYearOf(new Date().toLocaleDateString('sv-SE'));      // the date in local time

// ---------- Front matter ------------------------------------------------------

function parseValue(raw) {
  const value = raw.trim();
  if (!value) return '';
  if (value.startsWith('"') || value.startsWith('[')) {
    try { return JSON.parse(value); } catch { /* fall through */ }
  }
  if (value.startsWith("'") && value.endsWith("'")) return value.slice(1, -1).replaceAll("''", "'");
  return value;
}

/** Split a news file into { data, body }. Throws a readable error. */
export function parseFrontMatter(text) {
  const source = String(text ?? '').replace(/^﻿/, '').replace(/\r\n?/g, '\n');
  const match = source.match(/^---\n([\s\S]*?)\n---[ \t]*(?:\n|$)/);
  if (!match) throw new Error('Datoteka mora počinjati blokom podataka između dvije crte "---".');

  const raw = {};
  let last = null;
  match[1].split('\n').forEach((line, index) => {
    if (/^\s/.test(line) && last) { raw[last] += `\n${line}`; return; }        // the value goes on
    if (!line.trim() || line.trim().startsWith('#')) return;
    const pair = line.match(/^([A-Za-z_][\w-]*)\s*:(.*)$/);
    if (!pair) throw new Error(`Neispravan ${index + 2}. red: "${line.trim()}" (očekuje se "naziv: vrijednost").`);
    last = pair[1].toLowerCase();
    raw[last] = pair[2];
  });

  const data = Object.fromEntries(Object.entries(raw).map(([key, value]) => [key, parseValue(value)]));
  return { data, body: source.slice(match[0].length) };
}

const quote = (value) => JSON.stringify(String(value ?? ''));
const list = (value) => (Array.isArray(value) ? value : String(value ?? '').split(',').map((s) => s.trim()).filter(Boolean));

/** kategorija: Časopis, or ["Časopis", "Radionica"] → [{ id, hr, en }]; the English names are in kategorije.json. */
function categoryList(names) {
  return list(names)
    .map((name) => ({ id: categoryId(name), hr: String(name).trim(), en: '' }))
    .filter(({ id }, i, all) => id && all.findIndex((other) => other.id === id) === i);
}

/** dokumenti: ["a.pdf"] or [{"datoteka": "a.pdf", "naziv": "…"}] → [{ file, name }] */
const documentList = (value) => list(value)
  .map((d) => (typeof d === 'string' ? { file: d, name: '' } : { file: String(d?.datoteka ?? ''), name: String(d?.naziv ?? '') }))
  .filter((d) => d.file);

/** The pictures of a section, `media(name)`: with the folder of the news, or without it. */
const withPictures = (section, media) => ({
  ...section,
  ...(section.photo && { photo: media(section.photo) }),
  ...(section.photos && { photos: section.photos.map(media) }),
});

/** What is in vijest.md of a news that was removed. */
export const REMOVED_NEWS = '---\nobrisano: da\n---\n';
export function isRemovedNews(text) {
  try { return YES.includes(String(parseFrontMatter(text).data.obrisano ?? '').toLowerCase()); } catch { return false; }
}

// ---------- File → site data ----------------------------------------------------

/**
 * Convert one news file into the object the website uses.
 * `folder` is the news folder name (= its id). Returns { item, errors, warnings };
 * `item` is null when the file is unusable.
 */
export function newsFromFile(folder, text, { mediaBase = 'vijesti/' } = {}) {
  const errors = [];
  const warnings = [];

  let parsed;
  try { parsed = parseFrontMatter(text); } catch (error) { return { item: null, errors: [error.message], warnings }; }
  const { data } = parsed;

  const date = String(data.datum ?? '').trim();
  const categories = categoryList(data.kategorija);
  const media = (name) => (name && !/^(https?:)?\//.test(name) && !name.includes('/') ? `${mediaBase}${folder}/${name}` : name);

  if (!data.naslov) errors.push('Nedostaje naslov ("naslov:").');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) errors.push(`Datum mora biti u obliku 2026-11-04 (sada: "${date}").`);
  if (!categories.length) warnings.push('Nema kategorije ("kategorija:") – koristi se "Projekt".');
  if (!(Array.isArray(data.odjeljci) ? data.odjeljci : []).some(({ text }) => text?.hr?.trim())) warnings.push('Nema teksta vijesti ("odjeljci:").');
  if (errors.length) return { item: null, errors, warnings };

  return {
    errors,
    warnings,
    item: {
      id: folder,
      file: `${folder}/${NEWS_FILE}`,
      date,
      schoolYear: schoolYearOf(date),
      categories: categories.length ? categories : categoryList('Projekt'),
      phase: String(data.faza ?? '').trim(),
      demo: YES.includes(String(data.primjer ?? '').toLowerCase()),
      author: data.autor ?? '',
      image: media(data.slika ?? ''),
      imagePart: String(data.dio_slike ?? ''),
      documents: documentList(data.dokumenti).map((d) => ({ url: media(d.file), file: d.file, name: d.name || d.file })),
      title: { hr: data.naslov, en: data.naslov_en ?? '' },
      summary: { hr: data.sazetak ?? '', en: data.sazetak_en ?? '' },
      sections: (Array.isArray(data.odjeljci) ? data.odjeljci : []).map((section) => withPictures(section, media)),
      gallery: list(data.galerija).map(media),
    },
  };
}

// ---------- Editor → file ---------------------------------------------------------

/**
 * vijest.md from a news as the editor keeps it (src/editor/vijesti.js). `phase`: the name of the phase.
 * Files from the news's own folder are written without the folder.
 */
export function newsToFile(id, news, phase) {
  const lines = ['---'];
  const add = (key, value, raw = false) => {
    if (value == null || value === '' || (Array.isArray(value) && !value.length)) return;
    lines.push(`${key}: ${raw ? value : Array.isArray(value) ? JSON.stringify(value) : quote(value)}`);
  };
  const text = (value) => (value ?? '').trim();
  const name = (path) => path.replace(`vijesti/${id}/`, '');

  if (news.demo) add('primjer', 'da', true);
  add('naslov', text(news.title.hr));
  add('datum', news.date, true);
  add('kategorija', news.categories.length > 1 ? news.categories : news.categories[0]);
  add('faza', phase);
  add('sazetak', text(news.summary?.hr));
  add('slika', name(news.image), true);
  if (news.image) add('dio_slike', news.imagePart);
  add('galerija', news.gallery.map(name));
  add('dokumenti', news.documents.map((doc) => ({ datoteka: name(doc.file), naziv: text(doc.name) || name(doc.file) })));
  add('autor', text(news.author));
  add('naslov_en', text(news.title.en));
  add('sazetak_en', text(news.summary?.en));
  if (news.sections.length) {
    const sections = JSON.stringify(news.sections.map((section) => withPictures(section, name)), null, 2)
      .replace(/\{\s*("hr": "(?:[^"\\]|\\.)*"),\s*("en": "(?:[^"\\]|\\.)*")\s*\}/g, '{ $1, $2 }');      // a text in both languages in one line
    lines.push('odjeljci:', ...sections.split('\n').map((line) => `  ${line}`));
  }
  lines.push('---', '');
  return lines.join('\n');
}
