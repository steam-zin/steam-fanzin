// For the editor only (/editor/): marks which value from sadrzaj/ or of a news item an element shows,
// so it can be changed with a click on the page itself (src/editor/platno.js).
// On the published pages all of these return an empty string.
//
//   <h3${edit([goal, 'title'])}>                      the title of this goal
//   <div${edit([phase, 'start', 'end'])}>             more values together, in a card
//   <span${edit('issues.read')}>                      a text from tekstovi.json
//   <a${linkMark([issue, 'link'])}>                    where the address of a link is kept; it is changed together with the text
//   <li${listItem(goal)}>                             an item that can be moved and removed
//   <button${listItem(section.photos, 0)}>            the same for a list of plain texts
//   ${addButton([issue, 'articles'])}                 the button that adds an item, or what is still empty

import { getLanguage } from './i18n.js';
import { escapeHtml } from './format.js';

// Where an object is from: "tijek.json/2/phases/1". Copies ({ ...entry }) keep it.
const PLACE = Symbol('place');
let labels = null;

export const isEditing = () => labels !== null;

/** Words that are only in the editor; they are in the language of the page (src/editor/jezik.js sends their English). */
export const tell = (text, values = {}) => (labels?.[text] ?? text).replace(/\{(\w+)\}/g, (_, name) => values[name]);

/** names: what is written in an empty field and on the buttons that add, { 'ciljevi.json/*' + '/title': 'Naslov' } (with ? at the end: only in the empty field), and the words for tell(). */
export function startEditing(names) { labels = names; }

export function markPlaces(value, place) {
  if (value === null || typeof value !== 'object') return;
  value[PLACE] = place;
  for (const [key, part] of Object.entries(value)) markPlaces(part, `${place}/${key}`);
}

// The same for every item: "tijek.json/2/phases/1/title" → "tijek.json/*/phases/*" + "/title"; every news is "*.md".
export const anyItem = (place) => place.replace(/^[^/]+\.md(?=\/|$)/, '*.md').replace(/\/\d+(?=\/|$)/g, '/*');

const placesOf = ([owner, ...keys]) => (owner?.[PLACE] ? keys.map((key) => (key ? `${owner[PLACE]}/${key}` : owner[PLACE])) : []);

const otherLanguage = () => (getLanguage() === 'hr' ? 'en' : 'hr');

export function edit(...values) {
  if (!labels) return '';
  const places = values.flatMap((value) => (typeof value === 'string' ? `tekstovi.json/${value}` : placesOf(value)));
  if (!places.length) return '';
  const [[owner, key]] = values;
  const label = labels[`${anyItem(places[0])}?`] ?? labels[anyItem(places[0])] ?? '';
  const hint = owner?.[key]?.[otherLanguage()] || label;      // an empty translation shows what is to be translated
  return ` data-edit="${escapeHtml(places.join(' '))}" data-hint="${escapeHtml(hint)}" tabindex="0"`;
}

/** A text of a news or of the page "O projektu": in the editor exactly what is written in this language, on the site Croatian instead of what is missing. */
export const textOf = (value, localize) => (labels ? value?.[getLanguage()] ?? '' : localize(value));

/** The same for a longer text; in the editor what isn't written in this language yet shows the other one, faded. */
export function longTextOf(value, localize) {
  const own = textOf(value, localize);
  const other = !own && labels ? value?.hr || value?.en : '';
  return { text: own || other || '', faded: other ? ' is-untranslated' : '' };
}

export function linkMark(value) {
  const [place] = labels ? placesOf(value) : [];
  return place ? ` data-link="${escapeHtml(place)}"` : '';
}

export function listItem(owner, key = '') {
  const [place] = labels ? placesOf([owner, String(key)]) : [];
  return place ? ` data-item="${escapeHtml(place)}"` : '';
}

export function addButton(value) {
  const [place] = labels ? placesOf(value) : [];
  return place ? `<button type="button" class="edit-add" data-add="${escapeHtml(place)}">＋ ${escapeHtml(labels[anyItem(place)] ?? tell('Dodaj'))}</button>` : '';
}

const VERSIONS = { hr: 'Hrvatska verzija', en: 'Engleska verzija' };
const TRANSLATE = { hr: ['Prevedi na hrvatski', 'Ponovno prevedi na hrvatski'], en: ['Prevedi na engleski', 'Ponovno prevedi na engleski'] };
/**
 * Over a news or the page "O projektu": the automatic translation, and the version in the other language.
 * versions (versionsOf in editor.js): { shown, other: the languages, hasOther: there is a text in the other one, canTranslate: from the other one into this one, isDone: nothing is waiting for it }
 */
export function languageRow({ other, shown, hasOther, canTranslate, isDone }, className = '') {
  if (!labels) return '';
  const button = (mark, text) => `<button type="button" class="edit-add" ${mark}>${escapeHtml(text)}</button>`;
  return `<div class="container ${className} edit-language">${canTranslate ? button('data-translate', tell(TRANSLATE[shown][isDone ? 1 : 0])) : ''}${button(`data-version="${other}"`, `${hasOther ? '' : '＋ '}${tell(VERSIONS[other])}`)}</div>`;
}

/** A card of a news. `startedAs`: 1, 2… in the order they were started; 0 if it is already published. */
export const newsMark = (item) => (labels ? ` data-news="${escapeHtml(item.id)}"${listItem(item)}${item.startedAs ? ' data-new' : ''}` : '');
