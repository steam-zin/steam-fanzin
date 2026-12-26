// The looks of a section on the page "O projektu", in "Ukratko o projektu" on the home page and in a news: what is offered under "Dodaj odjeljak" and what a
// new section has in it. How they look on the page: assets/js/sections/blocks.js and css/pages.css.

import { hasContent } from '../assets/js/lib/content.js';
import { tr } from './jezik.js';

const pair = () => ({ hr: '', en: '' });
const several = (count, create) => Array.from({ length: count }, create);

const card = () => ({ title: pair(), text: pair() });
const person = () => ({ name: '', role: pair(), bio: pair() });
const number = () => ({ number: '', label: pair() });

/** The fields of all looks together (see polja.js); every section has only those of its own look. */
export const SECTION_FIELDS = [
  { key: 'title', label: 'Naslov', type: 'both' },
  { key: 'text', label: 'Tekst', type: 'article' },
  { key: 'photo', label: 'Fotografija', type: 'image', maxSize: 1920, kind: 'foto', photo: true },
  { key: 'caption', label: 'Opis fotografije', type: 'both', rich: true },
  { key: 'cards', type: 'list', one: 'Kartica', add: 'Dodaj karticu', create: card, fields: [{ key: 'title', label: 'Naslov', type: 'both' }, { key: 'text', label: 'Tekst', type: 'bothLong' }] },
  { key: 'steps', type: 'list', one: 'Korak', add: 'Dodaj korak', create: card, fields: [{ key: 'title', label: 'Naziv koraka', type: 'both' }, { key: 'text', label: 'Opis', type: 'bothLong' }] },
  { key: 'goals', type: 'list', one: 'Cilj', add: 'Dodaj cilj', create: card, fields: [{ key: 'title', label: 'Naslov', type: 'both' }, { key: 'text', label: 'Tekst', type: 'bothLong' }] },
  {
    key: 'people', type: 'list', one: 'Osoba', add: 'Dodaj osobu', create: person,
    fields: [
      { key: 'photo', label: 'Fotografija', type: 'image', optional: true, maxSize: 500, kind: 'osoba', photo: true, part: 'photoPart' },
      { key: 'photoPart', title: 'Dio fotografije', type: 'part', optional: true, image: 'photo', ratio: 1, initial: '50% 25%', help: 'Povucite okvir na dio fotografije koji se vidi.' },
      { key: 'name', label: 'Ime i prezime', type: 'text' },
      { key: 'role', label: 'Uloga', type: 'both' },
      { key: 'bio', label: 'O osobi', type: 'bothLong' },
    ],
  },
  { key: 'numbers', type: 'list', one: 'Brojka', add: 'Dodaj brojku', create: number, fields: [{ key: 'number', label: 'Broj', type: 'text' }, { key: 'label', label: 'Što taj broj znači', type: 'both' }] },
  { key: 'photos', type: 'list', one: 'Fotografija', add: 'Dodaj fotografije', addImages: { maxSize: 1920, kind: 'foto', photo: true }, fields: [{ key: '', label: 'Fotografija', type: 'image', maxSize: 1920, kind: 'foto', photo: true }] },
  { key: 'quote', label: 'Citat', type: 'bothLong' },
  { key: 'author', label: 'Tko je to rekao', type: 'text' },
  { key: 'source', label: 'Gdje je objavljen', type: 'both' },
];

// ---------- The small drawings of the looks

const bar = (x, y, width, height = 5) => `<rect x="${x}" y="${y}" width="${width}" height="${height}" rx="1" fill="var(--ink)"/>`;
const lines = (x, y, width, count, step = 7) => several(count, () => 0).map((_, i) => `<rect x="${x}" y="${y + i * step}" width="${i === count - 1 ? width * .65 : width}" height="3" rx="1" fill="var(--line-2)"/>`).join('');
const box = (x, y, width, height, fill = '#fff') => `<rect x="${x}" y="${y}" width="${width}" height="${height}" rx="2" fill="${fill}" stroke="var(--ink)" stroke-width="1.5"/>`;
const photo = (x, y, width, height) => `${box(x, y, width, height, 'var(--brand-soft)')}<path d="M${x + 1} ${y + height - 1}v${-height * .18}l${width * .3} ${-height * .3} ${width * .22} ${height * .2} ${width * .2} ${-height * .14} ${width * .28 - 2} ${height * .22}v${height * .2}z" fill="var(--hill-2)"/>`;
const draw = (...parts) => `<svg viewBox="0 0 120 76" aria-hidden="true">${parts.join('')}</svg>`;

/** cards, steps and goals are the same content; so are a text and a text with a photo */
export const TEMPLATES = [
  { id: 'photo-right', name: 'Tekst i fotografija', group: 'text', create: () => ({ text: pair(), photo: '', caption: pair() }), picture: draw(bar(8, 16, 32), lines(8, 29, 48, 5), photo(66, 14, 46, 48)) },
  { id: 'photo-left', name: 'Fotografija i tekst', group: 'text', create: () => ({ text: pair(), photo: '', caption: pair() }), picture: draw(photo(8, 14, 46, 48), bar(64, 16, 32), lines(64, 29, 48, 5)) },
  { id: 'photo', name: 'Fotografija', create: () => ({ photo: '', caption: pair() }), picture: draw(photo(26, 8, 68, 48), lines(26, 62, 44, 1)) },
  { id: 'text', name: 'Tekst', group: 'text', create: () => ({ text: pair() }), picture: draw(bar(8, 16, 28), lines(48, 17, 64, 7)) },
  { id: 'cards', name: 'Kartice', group: 'items', items: 'cards', create: () => ({ cards: several(3, card) }), picture: draw(bar(8, 10, 32), ...[8, 44.5, 81].map((x) => box(x, 24, 31, 42) + `<path d="M${x + .75} 24.75h29.5v9.5h-29.5z" fill="var(--brand-soft)"/><path d="M${x} 35h31" stroke="var(--ink)" stroke-width="1.5"/>` + bar(x + 5, 28, 14, 3) + lines(x + 5, 42, 21, 3, 6))) },
  { id: 'people', name: 'Osobe', create: () => ({ people: several(2, person) }), picture: draw(bar(8, 10, 32), ...[8, 63].map((x) => box(x, 24, 49, 42) + `<path d="M${x + .75} 24.75h47.5v17.5h-47.5z" fill="var(--brand-soft)"/><path d="M${x} 43h49" stroke="var(--ink)" stroke-width="1.5"/><circle cx="${x + 11}" cy="33.5" r="5" fill="var(--hill-2)"/>` + bar(x + 21, 29, 20, 3) + lines(x + 21, 35, 24, 1) + lines(x + 6, 50, 37, 2, 6))) },
  { id: 'steps', name: 'Koraci', group: 'items', items: 'steps', create: () => ({ steps: several(3, card) }), picture: draw(bar(8, 10, 32), '<path d="M14 32h74" stroke="var(--ink)" stroke-width="1.5"/>', ...[8, 46, 84].map((x, i) => `${box(x, 25, 14, 14, 'var(--brand-soft)')}<text x="${x + 7}" y="35.4" text-anchor="middle" font-size="9.5" font-weight="800" fill="var(--ink)">${i + 1}</text>` + bar(x, 46, 20, 3) + lines(x, 54, 28, 2, 6))) },
  { id: 'goals', name: 'Ciljevi', group: 'items', items: 'goals', create: () => ({ goals: several(3, card) }), picture: draw(bar(8, 10, 32), ...[[8, 0, '--hill-0'], [42.7, 1, '--hill-1'], [77.4, 0, '--brand']].map(([x, up, color], i) => `<path d="M${x} ${up ? 27 : 24}l34.7 ${up ? -3 : 3}v${up ? 34 : 39}l-34.7 ${up ? 8 : -8}z" fill="var(${color})" stroke="var(--ink)" stroke-width="1.5" stroke-linejoin="round"/>${bar(x + 5, 34, 17, 3).replace('--ink', i === 2 ? '--on-dark' : '--ink')}${lines(x + 5, 42, 22, 2, 6).replaceAll('var(--line-2)', i === 2 ? 'rgb(255 255 255 / .55)' : 'rgb(0 0 0 / .28)')}`)) },
  { id: 'numbers', name: 'Brojke', create: () => ({ numbers: several(3, number) }), picture: draw(bar(8, 10, 32), box(8, 24, 104, 42), '<path d="M42.7 24v42M77.3 24v42" stroke="var(--ink)" stroke-width="1.5"/>', ...[['12', 14], ['3', 49], ['85', 84]].map(([text, x]) => `<text x="${x}" y="46" font-size="17" font-weight="800" letter-spacing="-.5" fill="var(--ink)">${text}</text>` + lines(x, 54, 21, 1))) },
  { id: 'gallery', name: 'Fotografije', create: () => ({ photos: [] }), picture: draw(bar(8, 10, 32), ...[8, 44.5, 81].flatMap((x) => [photo(x, 23, 31, 20), photo(x, 47, 31, 20)])) },
  { id: 'quote', name: 'Citat', create: () => ({ quote: pair(), author: '', source: pair() }), picture: draw('<text x="7" y="36" font-size="38" font-weight="800" fill="var(--hill-2)">„</text>', bar(30, 20, 80, 6), bar(30, 32, 70, 6), bar(30, 44, 44, 6), lines(30, 60, 34, 1)) },
];

/** What a news can have: a text with photos. */
export const NEWS_LOOKS = TEMPLATES.filter(({ id }) => ['photo-right', 'photo-left', 'photo', 'text', 'gallery', 'quote'].includes(id));

/** "Ukratko o projektu": a text, with a photo on either side or without it. */
export const BRIEF_LOOKS = TEMPLATES.filter(({ group }) => group === 'text');

const templateOf = (id) => TEMPLATES.find((template) => template.id === id);
export const lookName = (id) => tr(templateOf(id)?.name ?? '');
export const createSection = (id) => ({ template: id, ...templateOf(id).create() });

/** The sections of a page, in these looks (see polja.js); `other`: the fields that are different there, { key: changes }. */
export const sectionsField = (looks, other = {}) => ({
  key: 'sections', type: 'list', one: 'Odjeljak', add: 'Dodaj odjeljak', templates: looks, create: createSection,
  fields: [{ key: 'template', label: 'Izgled', type: 'choice', options: looks.map(({ id, name }) => [id, name]) }, ...SECTION_FIELDS.map((field) => ({ ...field, ...other[field.key] }))],
});

/** The other looks that can show the same content. */
export const similarLooks = (section, looks) => looks.filter(({ id, group }) => id === section.template || (group && group === templateOf(section.template)?.group));

/** The same section in another look, with its title and the size of its photo if it has them; what that look doesn't have (the photo of "Tekst") goes away. */
export function inLook(section, id) {
  const { items } = templateOf(section.template);
  const next = createSection(id);
  for (const key of ['title', ...('photo' in next ? ['photoSize'] : []), ...Object.keys(next)]) if (key !== 'template' && key in section) next[key] = section[key];
  if (items) next[templateOf(id).items] = section[items];
  return next;
}

/** As it is published: without what was left empty. */
export function tidySections({ sections, ...page }) {
  const full = (value) => {
    if (Array.isArray(value)) return value.filter(hasContent).map(full);
    if (value === null || typeof value !== 'object' || 'hr' in value) return value;
    return Object.fromEntries(Object.entries(value).filter(([key, inner]) => key === 'template' || hasContent(inner)).map(([key, inner]) => [key, full(inner)]));
  };
  return { ...page, sections: full(sections) };
}
