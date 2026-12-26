// What can be edited on the page: one description for every value in sadrzaj/ and of a news. A value that is
// described here and marked in its template (lib/edit.js) can be changed with a click.
//
// part:  { file, name, page, target, fields }   one JSON file; target = where on the page it is
// field: { key, label, type, hint, optional, required }   key '' = the part or the item itself;
//        empty: what is written on the page while there is no text (else the label);
//        required: the same as checkContent() asks for, so a mistake can be shown where it is
//   text, both, bothLong, number        typed on the page; both = { hr, en }
//        rich: it can have bold and italic words, as every bothLong (isRich)
//   article                             a longer text with bold, lists…, typed on the page (tekst.js)
//   month, date, url, choice (options), color, presets
//   schoolYear                          one of the school years of the journal
//   categories, phase                   the categories of a news; the phase is chosen with them
//   lines                               a list, each in its own line
//   image (maxSize, kind: those of the same kind are first in the gallery, photo: kept as JPG, part: the key of its part)
//   part (image, ratio, initial, help)  which part of the picture is seen in a box of that shape, and how much larger: "50% 30% 1.6"
//   list  (one, title, fields, create, summary, thumb, add, addEmpty, addImages, addFiles, templates: sekcije.js)
//   years                               the school years of a partner, with its people in each
//
// The words are written here in Croatian; partsOf() and fieldsOf() give them in the language of the page.

import { CONTENT_FILES } from '../assets/js/lib/content.js';
import { anyItem } from '../assets/js/lib/edit.js';
import { thisSchoolYear } from '../assets/js/lib/news-file.js';
import { tr } from './jezik.js';
import { BRIEF_LOOKS, NEWS_LOOKS, TEMPLATES, sectionsField } from './sekcije.js';

const FIELD_OPTIONS = [['S', 'S – Znanost'], ['T', 'T – Tehnologija'], ['E', 'E – Inženjerstvo'], ['A', 'A – Umjetnost'], ['M', 'M – Matematika']];
const thisMonth = () => new Date().toLocaleDateString('sv-SE').slice(0, 7);

const PICTURE_KINDS = [['illustration', 'Ilustracija'], ['photo', 'Fotografija']];
const PICTURE = { maxSize: 1000, kind: 'slika' };
const newId = () => [...crypto.getRandomValues(new Uint8Array(6))].map((n) => 'abcdefghijklmnopqrstuvwxyz0123456789'[n % 36]).join('');
/** Entered by hand, the same in the journal and in "Tijek"; the name "Broj 3" and the mark "03/03" come from them (lib/journal.js). */
const ISSUE_NUMBER = [
  { key: 'number', label: 'Broj časopisa', type: 'number', required: true },
  { key: 'schoolYear', title: 'Školska godina', label: 'Školska godina', type: 'schoolYear' },
];

const PARTS = [
  {
    file: CONTENT_FILES.issues, name: 'Časopis', page: 'index.html', target: '#casopis',
    fields: [{
      key: '', type: 'list', one: 'Broj|časopis', add: 'Objavi novi broj',
      create: () => ({ id: newId(), number: '', schoolYear: '', articles: [] }),
      fields: [
        ...ISSUE_NUMBER,
        { key: 'published', label: 'Kad je izašao', type: 'both', optional: true },
        { key: 'pages', label: 'Broj stranica', type: 'number', optional: true },
        { key: 'copies', label: 'Naklada', type: 'number', optional: true },
        { key: 'cover', label: 'Naslovnica|broj', type: 'image', required: true, maxSize: 1200, kind: 'naslovnica' },
        { key: 'link', label: 'Poveznica za čitanje', type: 'url', required: true },
        {
          key: 'articles', type: 'list', one: 'Rad', add: 'Dodaj rad',
          create: () => ({ title: '', author: '', field: 'S' }),
          fields: [
            { key: 'title', label: 'Naslov rada', required: true, type: 'text' },
            { key: 'author', label: 'Autor', required: true, type: 'text' },
            { key: 'field', label: 'Područje', type: 'choice', options: FIELD_OPTIONS },
            { key: 'page', label: 'Stranica', type: 'number', optional: true },
          ],
        },
        {
          key: 'pictures', type: 'list', optional: true, one: 'Slika', title: 'Ilustracije i fotografije', add: 'Dodaj slike', addEmpty: 'Dodaj osobu bez slike', thumb: 'image',
          addImages: { key: 'image', ...PICTURE },
          create: (pictures) => ({ kind: pictures.at(-1)?.kind ?? 'illustration', author: '' }),
          summary: ({ author, class: group, kind }) => [author || tr('Upišite autora'), [group, tr(PICTURE_KINDS.find(([id]) => id === kind)?.[1] ?? '')].filter(Boolean).join(' · ')],
          fields: [
            { key: 'image', label: 'Slika', type: 'image', optional: true, ...PICTURE },
            { key: 'author', label: 'Autor', required: true, type: 'text' },
            { key: 'class', label: 'Razred', type: 'text', optional: true, half: true },
            { key: 'kind', label: 'Vrsta', type: 'choice', options: PICTURE_KINDS, half: true },
          ],
        },
      ],
    }],
  },
  {
    file: CONTENT_FILES.timeline, name: 'Tijek', page: 'index.html', target: '#tijek-casopisa',
    fields: [{
      key: '', type: 'list', one: 'Broj|časopis', add: 'Novi broj',
      create: () => ({ id: newId(), number: '', schoolYear: '', phases: [] }),
      fields: [
        ...ISSUE_NUMBER,
        {
          key: 'phases', type: 'list', one: 'Faza', add: 'Dodaj fazu',
          create: () => ({ title: { hr: '', en: '' }, text: { hr: '', en: '' }, start: thisMonth() }),
          fields: [
            { key: 'title', label: 'Naziv faze', required: true, type: 'both' },
            { key: 'text', label: 'Opis', type: 'bothLong' },
            { key: 'start', label: 'Početak', type: 'month' },
            { key: 'end', label: 'Kraj', type: 'month', optional: 'još traje' },
          ],
        },
      ],
    }],
  },
  {
    file: CONTENT_FILES.quotes, name: 'Citati', page: 'index.html', target: '.quotes',
    fields: [{
      key: '', type: 'list', one: 'Citat', add: 'Dodaj citat',
      create: () => ({ text: { hr: '', en: '' }, author: '' }),
      fields: [
        { key: 'text', label: 'Citat', required: true, type: 'bothLong' },
        { key: 'author', label: 'Tko je to rekao', required: true, type: 'text' },
        { key: 'source', label: 'Gdje je objavljen', type: 'both', optional: true },
      ],
    }],
  },
  {
    file: CONTENT_FILES.brief, name: 'Ukratko o projektu', page: 'index.html', target: '#projekt',
    fields: [sectionsField(BRIEF_LOOKS, { text: { type: 'bothLong' } })],
  },
  {
    file: CONTENT_FILES.goals, name: 'Ciljevi', page: 'index.html', target: '#ciljevi',
    fields: [{
      key: '', type: 'list', one: 'Cilj', add: 'Dodaj cilj',
      create: () => ({ title: { hr: '', en: '' }, text: { hr: '', en: '' } }),
      fields: [
        { key: 'title', label: 'Naslov', required: true, type: 'both' },
        { key: 'text', label: 'Tekst', type: 'bothLong' },
      ],
    }],
  },
  {
    file: CONTENT_FILES.about, name: 'O projektu', page: 'about.html', target: '#main',
    fields: [sectionsField(TEMPLATES)],
  },
  {
    file: CONTENT_FILES.partners, name: 'Partneri', page: 'index.html', target: '#partneri',
    fields: [{
      key: '', type: 'list', one: 'Partner', add: 'Dodaj partnera',
      // A new one is a partner in this school year
      create: () => ({ id: '', name: '', logo: '', years: [{ schoolYear: thisSchoolYear() }] }),
      fields: [
        { key: 'name', label: 'Naziv', required: true, type: 'text' },
        { key: 'logo', label: 'Logotip', required: true, type: 'image', maxSize: 800, kind: 'logo', wide: 'wide' },
        { key: 'years', title: 'Školska godina', type: 'years', required: true, hint: 'Svaka osoba u svoj red.' },
      ],
    }],
  },
  {
    file: CONTENT_FILES.settings, name: 'Boje i kontakt', page: 'index.html', target: '#kontakt',
    fields: [
      { key: 'colors', title: 'Boje', type: 'presets', options: [
        ['Tirkizna', { theme: '#14807a', themeDark: '#2b5874' }],
        ['Ružičasta', { theme: '#c2417c', themeDark: '#6a2f5f' }],
      ] },
      { key: 'colors/theme', label: 'Glavna boja', type: 'color', hint: 'Gumbi, poveznice, grafovi i svijetla brda.' },
      { key: 'colors/themeDark', label: 'Tamna boja', type: 'color', hint: 'Podnožje i tamna brda.' },
      { key: 'contact/emails', title: 'Kontakt', label: 'E-mail adrese', type: 'lines', hint: 'Svaka u svoj red.' },
      { key: 'contact/name', label: 'Naziv škole', type: 'text' },
      { key: 'contact/address', label: 'Adresa', type: 'text' },
      { key: 'contact/website', label: 'Mrežna stranica', type: 'url' },
      {
        key: 'social', type: 'list', one: 'Mreža', title: 'Društvene mreže', add: 'Dodaj mrežu',
        create: () => ({ label: '', href: '' }),
        fields: [{ key: 'label', label: 'Naziv', type: 'text', required: true }, { key: 'href', label: 'Poveznica', type: 'url', required: true }],
      },
    ],
  },
  {
    // Added in a news, named on the page "Vijesti" or in the card of a news (categories in obrazac.js)
    file: CONTENT_FILES.categories, name: 'Kategorije vijesti', page: 'news.html', target: '#main',
    fields: [{ key: '', type: 'list', one: 'Kategorija', fields: [{ key: 'name', label: 'Naziv', type: 'both', required: true }, { key: 'color', label: 'Boja', type: 'color' }] }],
  },
  { file: CONTENT_FILES.texts, name: 'Naslovi i gumbi', page: 'index.html', target: '#main', fields: [{ key: '', title: 'Svi tekstovi', type: 'texts' }] },
];

/** A news item ("<id>.md" in the content, see vijesti.js). */
export const NEWS_FIELDS = [
  { key: 'title', label: 'Naslov vijesti', type: 'both', required: true },
  { key: 'summary', label: 'Tekst za pregled', rich: true, empty: 'Jedna do dvije rečenice', type: 'both' },
  { key: 'date', title: 'Datum', label: 'Datum', type: 'date', required: true },
  { key: 'categories', title: 'Kategorije', label: 'Kategorija', one: 'Kategorija', type: 'categories', required: true },
  { key: 'phase', label: 'Faza časopisa', type: 'phase' },
  { key: 'author', label: 'Ime autora', type: 'text' },
  { key: 'image', label: 'Naslovna fotografija', type: 'image', maxSize: 1920, kind: 'naslovna', photo: true, part: 'imagePart' },
  { key: 'imagePart', title: 'Dio slike', type: 'part', optional: true, image: 'image', ratio: 16 / 9, help: 'Povucite okvir na dio slike koji se vidi u bloku vijesti.' },
  sectionsField(NEWS_LOOKS),
  {
    key: 'gallery', type: 'list', title: 'Fotogalerija', one: 'Fotografija', add: 'Dodaj fotografije',
    addImages: { maxSize: 1920, kind: 'foto', photo: true },
    fields: [{ key: '', label: 'Fotografija', type: 'image', maxSize: 1920, kind: 'foto', photo: true }],
  },
  {
    key: 'documents', type: 'list', title: 'Dokumenti', one: 'Dokument', add: 'Dodaj dokument', addFiles: true,
    fields: [{ key: 'name', label: 'Naziv dokumenta', type: 'text' }],
  },
];
/** The sentences in tekstovi.json. */
export const RICH_TEXTS = ['footer.funding', 'activities.empty', 'news.noResults'];

/** Groups of tekstovi.json by the first word of the key; page and target are where they are seen. */
export const TEXT_GROUPS = [
  { id: 'nav', title: 'Izbornik', page: 'index.html', target: '#main' },
  { id: 'about', title: 'Ukratko o projektu', page: 'index.html', target: '#projekt' },
  { id: 'goals', title: 'Ciljevi', page: 'index.html', target: '#ciljevi' },
  { id: 'news', title: 'Vijesti', page: 'news.html', target: '#main' },
  { id: 'article', title: 'Stranica jedne vijesti', page: 'article.html', target: '#main' },
  { id: 'issues', title: 'Časopis', page: 'index.html', target: '#casopis' },
  { id: 'activities', title: 'Tijek', page: 'index.html', target: '#tijek-casopisa' },
  { id: 'numbers', title: 'Brojke', page: 'index.html', target: '#brojke' },
  { id: 'field', title: 'STEAM područja', page: 'index.html', target: '#brojke' },
  { id: 'quotes', title: 'Citati', page: 'index.html', target: '.quotes' },
  { id: 'partners', title: 'Partneri', page: 'index.html', target: '#partneri' },
  { id: 'footer', title: 'Podnožje', page: 'index.html', target: '#kontakt' },
  { id: 'qr', title: 'QR kod', page: 'index.html', target: '#main' },
  { id: 'meta', title: 'Opis za tražilice', page: 'index.html', target: '#main' },
];

/** The order in which an issue is written in casopis.json. */
export const ISSUE_KEYS = ['id', 'number', 'schoolYear', 'published', 'pages', 'copies', 'cover', 'link', 'articles', 'pictures'];

const inLanguage = ({ ...field }) => {
  for (const key of ['label', 'title', 'one', 'add', 'hint', 'empty', 'optional']) if (typeof field[key] === 'string') field[key] = tr(field[key]);
  if (Array.isArray(field.placeholder)) field.placeholder = field.placeholder.map((text) => tr(text));
  if (field.type === 'choice') field.options = field.options.map(([id, name]) => [id, tr(name)]);
  if (field.type === 'presets') field.options = field.options.map(([name, colors]) => [tr(name), colors]);
  if (field.fields) field.fields = field.fields.map(inLanguage);
  return field;
};

export const partsOf = () => PARTS.map((part) => ({ ...inLanguage(part), name: tr(part.name) }));

/** Every field by its place: 'ciljevi.json/*' + '/title' → field. The list itself is at 'ciljevi.json'. */
export function fieldsOf(parts) {
  const fields = new Map();
  const add = (list, place) => {
    for (const field of list) {
      const at = field.key ? `${place}/${field.key}` : place;
      fields.set(at, field);
      if (field.type === 'list') add(field.fields, `${at}/*`);
    }
  };
  for (const part of parts) add(part.fields, part.file);
  add(NEWS_FIELDS.map(inLanguage), '*.md');
  return fields;
}

export const fieldAt = (fields, place) => fields.get(anyItem(place)) ?? (place.startsWith(`${CONTENT_FILES.texts}/`) ? { label: tr('Tekst'), type: 'both', rich: RICH_TEXTS.includes(place.split('/')[1]) } : null);
/** Can some of its words be bold or in italics: sentences can, titles, names and buttons can't. It is shown with richText() (lib/markdown.js). */
export const isRich = (field) => !!field && (field.type === 'bothLong' || !!field.rich);
