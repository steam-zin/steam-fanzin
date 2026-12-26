// A news item as the editor keeps it. In the content it is under "<id>.md", next to the files
// from sadrzaj/, and its fields are described in polja.js (NEWS_FIELDS):
//
//   { title: { hr, en }, summary (only if it was added), date, categories: ['Časopis'] (their English names and colours are in kategorije.json),
//     phase (id), author, image: 'vijesti/<id>/naslovna.jpg' (only on its card), imagePart,
//     sections: the text, as on the page "O projektu" (sekcije.js), gallery: ['vijesti/<id>/1.jpg'], documents: [{ file, name }], demo }

import { tr } from './jezik.js';
import { createSection, tidySections } from './sekcije.js';
import { hasContent } from '../assets/js/lib/content.js';
import { NEWS_FILE, categoryId, isCategory, newsFromFile, newsToFile, schoolYearOf, withCategories } from '../assets/js/lib/news-file.js';
import { matchPhase, phaseName } from '../assets/js/lib/phases.js';

export const isNewsFile = (file) => file.endsWith('.md');
export const idOf = (file) => file.replace(/\.md$/, '');
export const folderOf = (file) => `vijesti/${idOf(file)}`;

const pair = (value) => ({ hr: value?.hr ?? '', en: value?.en ?? '' });
const today = () => new Date().toLocaleDateString('sv-SE');   // YYYY-MM-DD in local time

/** It begins with a text, so the writing can begin at once. */
export const emptyNews = () => ({
  title: pair(), date: today(), categories: [], phase: '', author: '',
  image: '', imagePart: '', sections: [createSection('text')], gallery: [], documents: [], demo: false,
});

/** 8 random characters (a–z, 0–9): with the date in front, two news can never clash. */
export function newId() {
  const chars = 'abcdefghijklmnopqrstuvwxyz0123456789';
  return `${today()}-${[...crypto.getRandomValues(new Uint8Array(8))].map((n) => chars[n % chars.length]).join('')}`;
}

/** Nothing was written yet: such a news is kept, but it is not a change. */
export const isEmptyNews = (news) => !hasContent([news.title, news.summary, news.sections]) && !news.image && !news.gallery.length && !news.documents.length;

/** From data/news.json. */
export const fromSite = (item) => ({
  title: pair(item.title), ...(hasContent(item.summary) && { summary: pair(item.summary) }), date: item.date,
  categories: item.categories.map(({ hr }) => hr), phase: item.phase ?? '', author: item.author ?? '',
  image: item.image ?? '', imagePart: item.imagePart ?? '', sections: item.sections ?? [], gallery: [...(item.gallery ?? [])],
  documents: (item.documents ?? []).map((doc) => ({ file: doc.url, name: doc.name })),
  demo: !!item.demo,
});


/** For the pages, the same as in data/news.json. `known`: kategorije.json; `sizeOf(path)` of a document. */
export const toSite = (file, news, known, sizeOf) => ({
  ...news,
  id: idOf(file),
  schoolYear: schoolYearOf(news.date),
  categories: withCategories(news.categories.filter(Boolean).map((hr) => ({ id: categoryId(hr), hr, en: '' })), known).map((category) => ({ ...category, index: known.findIndex(isCategory(category.hr)) })),
  documents: news.documents.map((doc) => ({ ...doc, url: doc.file, file: doc.file.split('/').pop(), size: sizeOf(doc.file) })),
});

/** vijest.md; a news is tied to a phase by the names of the issue and of the phase. */
export function newsText(file, news, timeline) {
  const found = matchPhase(timeline, news.phase);
  return newsToFile(idOf(file), withNamed(news), found && phaseName(found.entry, found.phase));
}
/** Without a category that is just being added and has no name yet, and without what was left empty. */
const withNamed = (news) => ({ ...tidySections(news), categories: news.categories.filter(Boolean) });

/** The same news gives the same text, whatever the phase is called now. */
export const newsKey = (file, news) => newsToFile(idOf(file), withNamed(news), news.phase);

/** vijest.md → a news, or an error in plain words. */
export function readNews(id, text, timeline) {
  const { item, errors } = newsFromFile(id, text);
  if (!item) throw new Error(tr('Vijest u toj datoteci nije ispravna: {what}', { what: errors.join(' ') }));
  const news = fromSite(item);
  return { ...news, phase: matchPhase(timeline, item.phase)?.id ?? '' };
}

/** "vijesti/2026-11-04-k3f9q2xa/1.jpg" (also without vijesti/) → { id, name, isText }, or null. */
export function inNewsFolder(path) {
  const [, id, name] = path.match(/(?:^|\/)(\d{4}-\d{2}-\d{2}-[\w-]+)\/([^/]+)$/) ?? [];
  return id ? { id, name, isText: name === NEWS_FILE } : null;
}
