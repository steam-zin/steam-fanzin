// The editor. The real page fills the window and is edited by clicking on it (platno.js);
// everything else is in the menu of one button that can be moved (gumb.js).
//
// This file keeps the content: the files from sadrzaj/ and every news as "<id>.md" (vijesti.js),
// the draft in this browser, the changes that can be undone, and the file that is made at the end.
// "Završi" downloads the changed JSON, or a ZIP with the folders sadrzaj/ and vijesti/ if there
// is more; the maintainer puts them over the ones on GitHub and the site is rebuilt. Here the changes
// are over then: the real page opens, and the file stays in "Povijest izmjena" until it is removed.

import { CONTENT_FILES, UPLOADS_FOLDER, checkContent, checkSections, hasContent, isContentFile, prettyJson, siteData } from '../assets/js/lib/content.js';
import { CATEGORY_COLORS, MAGAZINE_CATEGORY, REMOVED_NEWS, automaticColor, categoryId, categoryKey, isCategory, isRemovedNews, slugify, thisSchoolYear } from '../assets/js/lib/news-file.js';
import { issueTitle, newestFirst, personKey } from '../assets/js/lib/journal.js';
import { getLanguage } from '../assets/js/lib/i18n.js';
import { allPhases, matchPhase } from '../assets/js/lib/phases.js';
import { escapeHtml, plainText, renderMarkdown, richText } from '../assets/js/lib/markdown.js';
import { partCss } from '../assets/js/lib/format.js';
import { $, $$, DEVICES, FILE_LIMIT, codeOf, download, fileName, fitPreview, resizeImage, safeFileName, sign, sizeOfPicture } from './common.js';
import { choosePictures } from './galerija.js';
import { finishDraft, loadDraft, loadHistory, removeFinished, saveDraft, saveFinished } from './drafts.js';
import { createButton } from './gumb.js';
import { locale, pageWords, setLanguage, tr, trMessage } from './jezik.js';
import { articleDifference, canonical, differences, merge, richDifference, textDifference } from './izmjene.js';
import { fieldElement, h, write } from './obrazac.js';
import { createCanvas } from './platno.js';
import { ISSUE_KEYS, TEXT_GROUPS, fieldAt, fieldsOf, isRich, partsOf } from './polja.js';
import { quotes, translateElements, translateTexts } from './prijevod.js';
import { inLook, lookName, tidySections } from './sekcije.js';
import { toInline, toMarkdown } from './tekst.js';
import { emptyNews, folderOf, fromSite, idOf, inNewsFolder, isEmptyNews, isNewsFile, newId, newsKey, newsText, readNews, toSite } from './vijesti.js';
import { createZip, readZip } from './zip.js';

const DRAFT = 'stranica';
const PLACE = 'steamfanzin:editor-stranica';
const MESSAGE = 'steamfanzin:poruka';         // shown on the real page (assets/js/main.js)
const PAGES = [['index.html', 'Naslovnica'], ['about.html', 'O projektu'], ['news.html', 'Vijesti']];      // named in tr()
// Shown on the page until a picture is chosen
const NO_PICTURE = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 4 5"><path fill="#dfe6e5" d="M0 0h4v5H0z"/></svg>')}`;

const copy = (value) => JSON.parse(JSON.stringify(value));
const wait = (time) => new Promise((resolve) => { setTimeout(resolve, time); });

const frame = $('[data-frame]');
const button = $('[data-button]');

let published = {};                           // what is on the site now
let files = {};                               // the same files with the changes; a news that was removed isn't here
const sizes = new Map();                      // documents on the site: address → size
const uploads = new Map();                    // new pictures and documents: path → { blob, url }
const bases = {};                             // what was published when a file was first changed; null for a new one
let finished = [];                            // the files that were made here, the last one first: { at, name, blob, parts }
const automatic = new Map();                  // English text → the Croatian one it was automatically translated from, or the other way round
let fields = new Map();                       // the description of every value, by its place
const preview = { page: 'index.html', news: null, query: '', target: null, open: null, device: innerWidth < 700 ? 'mobile' : 'desktop', lang: 'hr', version: null, ready: false, held: false };


// ---------- Content -------------------------------------------------------------------

/** Pages made of sections. */
const hasSections = (file) => [CONTENT_FILES.about, CONTENT_FILES.brief].includes(file);

/** As it is published: empty cards and sections, and `was`, are only in the editor. */
function tidy(file, content) {
  const withoutMark = ({ was, ...item }) => item;
  if (hasSections(file)) return tidySections(content);
  if (file === CONTENT_FILES.categories) return content.filter(categoryKey).map(withoutMark);
  if (file === CONTENT_FILES.timeline) return content.map((entry) => ({ ...entry, phases: (entry.phases ?? []).map(withoutMark) }));
  return content;
}
/** The same for the same content, however it is written. */
const keyOf = (file, content) => (content == null ? null : isNewsFile(file) ? newsKey(file, content) : canonical(tidy(file, content)));
const isChanged = (file) => keyOf(file, files[file]) !== keyOf(file, published[file]) && (file in published || !isNewsFile(file) || !isEmptyNews(files[file]));
/** A published news that is to be deleted. */
const isRemoved = (file) => file in published && !files[file];
const changedFiles = () => [...Object.keys(files), ...Object.keys(published).filter(isRemoved)].filter(isChanged);
/** Has it changed only because something it is tied to has another name here, or was removed? */
const isFollowing = (file) => isNewsFile(file) && !!files[file] && !!published[file]
  && keyOf(file, files[file]) === keyOf(file, asNow(file, published[file]));
/** What is counted and listed; everything that has changed is in the file at the end. */
const ownChanges = () => changedFiles().filter((file) => !isFollowing(file));
/** News that are not on the site yet, the last one first; also those without a single word. */
const startedNews = () => Object.keys(files).filter((file) => isNewsFile(file) && !(file in published)).reverse();
/** Somebody else's version was published after this one was started. */
const isConflict = (file) => isChanged(file) && !!bases[file] && keyOf(file, bases[file]) !== keyOf(file, published[file]);

/** A text in the language of the page, or in the other one. */
const inLanguage = (pair) => pair?.[preview.lang] || pair?.hr || pair?.en || '';
const issues = () => files[CONTENT_FILES.issues];
const timeline = () => files[CONTENT_FILES.timeline];
const findPart = (file) => partsOf().find((part) => part.file === file);
const partName = (file, title = (files[file] ?? published[file])?.title) => (isNewsFile(file)
  ? tr('Vijest „{name}”', { name: inLanguage(title) || tr('bez naslova') })
  : findPart(file)?.name ?? file);

const isUsed = (path) => changedFiles().filter((file) => files[file]).some((file) => (isNewsFile(file)
  ? path.startsWith(`${folderOf(file)}/`) && newsKey(file, files[file]).includes(path.split('/').pop())
  : JSON.stringify(files[file]).includes(`"${path}"`)));
/** New files that the changed content really uses. */
const usedUploads = () => [...uploads].filter(([path]) => isUsed(path));

// A picture is called by the code of the file it was made from (codeOf) and nothing else, a document also by its own
// name, so two different files never clash. A picture for a smaller and for a larger place may have the same name.
/** An address in this folder that nothing has. `taken`: addresses that are also not free. */
function freePath(folder, name, taken = []) {
  const known = JSON.stringify([published, files]);
  const path = (n) => `${folder}/${n === 1 ? name : name.replace(/(\.\w+)$/, `-${n}$1`)}`;
  const isTaken = (wanted) => taken.includes(wanted) || uploads.has(wanted) || known.includes(`"${wanted}"`);
  let n = 1;
  while (isTaken(path(n))) n++;
  return path(n);
}

const urlOf = (path) => uploads.get(path)?.url ?? `../${path}`;
/** A picture or a document as it is now, new or from the site; null: it isn't there. */
async function fileAt(path) {
  if (uploads.has(path)) return uploads.get(path).blob;
  const response = await fetch(urlOf(path));
  return response.ok ? response.blob() : null;
}

/**
 * A picture from the site is used once more, in this folder: every news has its pictures in its own, so it stays whole
 * when another one is removed. It is added as a new one also where it already is: until the changes
 * are published, somebody may remove it from the site.
 */
async function reuse(path, folder) {
  const blob = await fileAt(path);
  if (!blob) throw new Error(tr('Te slike više nema na stranici.'));
  const same = `${folder}/${fileName(path)}`;
  if (same === path) return addUpload(path, blob);
  const there = JSON.stringify([published, files]).includes(`"${same}"`) || uploads.has(same) ? await fileAt(same) : null;
  return addUpload(there && !(await isSameFile(there, blob)) ? freePath(folder, fileName(path)) : same, blob);
}

const codeIn = (path) => fileName(path).split(/[-.]/)[0];
/** How long a file is, without taking it from the site. */
const lengthOf = async (path) => uploads.get(path)?.blob.size
  ?? Number((await fetch(urlOf(path), { method: 'HEAD' }).catch(() => null))?.headers.get('content-length'));

/**
 * The same picture is never kept twice, whatever it is called where it comes from: → the path of the one on the site
 * that was made from this file and is large enough here, or is this very file. `wanted`: what would be made from it now.
 */
async function sameOnSite(file, code, wanted) {
  const paths = pictures().map(({ path }) => path);
  for (const path of paths.filter((other) => codeIn(other) === code)) {
    if (wanted.isClear && path.endsWith('.jpg')) continue;                         // it has lost its transparency
    if (path.endsWith('.svg') || (await sizeOfPicture(urlOf(path)).catch(() => null))?.width >= wanted.width) return path;
  }
  // One that was taken from the site has the code of the file it was made from, not its own
  const lengths = await Promise.all(paths.map(lengthOf));
  for (const path of paths.filter((_, i) => lengths[i] === file.size)) {
    const there = await fileAt(path);
    if (there && await isSameFile(there, file)) return path;
  }
  return null;
}

/** Every picture of the site, with the changes; a picture that is in several news only once. The new ones first, then those of this kind (polja.js). */
function pictures(kind) {
  const found = new Map();                     // file name → { path, kind }
  const collect = (value, [first, ...rest], field) => {
    if (first === undefined) { if (value && !found.has(fileName(value))) found.set(fileName(value), { path: value, kind: field.kind }); }
    else if (first === '*') (value ?? []).forEach((item) => collect(item, rest, field));
    else collect(value?.[first], rest, field);
  };
  for (const [pattern, field] of fields) {
    if (field.type !== 'image') continue;
    const [root, ...steps] = pattern.split('/');
    for (const set of [files, published]) for (const file of Object.keys(set)) if (root === (isNewsFile(file) ? '*.md' : file)) collect(set[file], steps, field);
  }
  const added = [...uploads.keys()].map(fileName);
  const rank = (picture) => (added.includes(fileName(picture.path)) ? -1 - added.indexOf(fileName(picture.path)) : picture.kind === kind ? 0 : 1);
  return [...found.values()].sort((a, b) => rank(a) - rank(b)).map(({ path }) => ({ path, url: urlOf(path) }));
}

// A picture from a ZIP or an older draft comes without its type, and browsers show an SVG only with it
const TYPES = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif', svg: 'image/svg+xml', pdf: 'application/pdf' };
function addUpload(path, file) {
  const blob = file.type ? file : file.slice(0, file.size, TYPES[path.split('.').pop().toLowerCase()] ?? '');
  uploads.set(path, { blob, url: URL.createObjectURL(blob) });
  return path;
}

/** "tijek.json/2/phases/1/title" → the object it is in and its name there. */
function locate(place) {
  const path = place.split('/');
  const key = path.pop();
  return { key, owner: path.reduce((object, step) => object?.[step], files) };
}
/** The places of all items in the list with this one, as they are shown: the newest issue is the first. */
function itemsWith(place) {
  const list = place.replace(/\/\d+$/, '');
  const { owner } = locate(place);
  if (list === place || !Array.isArray(owner)) return [];
  const places = owner.map((_, i) => `${list}/${i}`);
  return [CONTENT_FILES.issues, CONTENT_FILES.timeline].includes(list) ? places.reverse() : places;
}

/** The page has to show this one: an issue, or its "Tijek". */
function shownItem(place) {
  const [file, index] = place.split('/');
  const name = Object.keys(CONTENT_FILES).find((key) => CONTENT_FILES[key] === file);
  return ['issues', 'timeline'].includes(name) && files[file][index] ? { [name]: files[file][index].id } : null;
}
const isPartners = (place) => place.split('/')[0] === CONTENT_FILES.partners;

const temporaryId = /^novi\d*$/;
/** A new partner gets its short name ("fsb") from its name, once it is written. */
function namePartners() {
  const partners = files[CONTENT_FILES.partners];
  for (const partner of partners) {
    if (!temporaryId.test(partner.id) || !partner.name.trim()) continue;
    const words = slugify(partner.name, 200).split('-').filter((word) => word.length > 2);
    const base = words.length > 1 ? words.map((word) => word[0]).join('') : words[0] ?? 'partner';
    let id = base;
    for (let n = 2; partners.some((other) => other !== partner && other.id === id); n++) id = `${base}${n}`;
    partner.id = id;
    changed();
  }
}


// ---------- What is tied to something else ------------------------------------------------
// A news to its phase and categories, by their names. When the other
// thing gets a new name or goes away, here or with "Odbaci", they follow: nothing is left behind.

/**
 * Phases and categories get `was`: the name under which each one is published. It stays when
 * it gets another name here; a new one doesn't have it. `site`: what is published.
 */
function markNames(content, site = published) {
  const mark = (items, known, guess) => {
    const free = new Set(known.map(({ name }) => name));
    const found = new Map();
    for (const find of [({ item }) => item.was, ({ name }) => name, (entry) => known.find((other) => guess(entry, other))?.name]) {
      for (const entry of items) { const was = !found.has(entry) && find(entry); if (was && free.delete(was)) found.set(entry, was); }
    }
    for (const entry of items) if (found.has(entry)) entry.item.was = found.get(entry); else delete entry.item.was;
  };
  const categories = (list) => list.map((item, i) => ({ item, name: categoryId(categoryKey(item)), at: `${i}/${list.length}` }));
  const phases = (list) => allPhases(list).map(({ id, entry, phase }) => ({ item: phase, name: id, at: `${entry.id}/${entry.phases.indexOf(phase)}/${entry.phases.length}` }));
  const { categories: names, timeline: entries } = CONTENT_FILES;
  // From an older draft or a file there is no `was`: then it is the one in the same place
  if (content[names]) mark(categories(content[names]), categories(site[names]), (a, b) => (a.item.name.en && a.item.name.en === b.item.name.en) || (a.at === b.at && a.item.color === b.item.color));
  if (content[entries]) mark(phases(content[entries]), phases(site[entries]), (a, b) => a.at === b.at);
}

/** The published content of this file, tied to the phases and categories as they are here. */
function asNow(file, content) {
  const result = copy(content);
  if (isNewsFile(file)) {
    result.phase = content.phase && (allPhases(timeline()).find(({ phase }) => phase.was === content.phase)?.id ?? '');
    result.categories = content.categories.flatMap((name) => {
      const category = categoryList().find(({ was }) => was === categoryId(name));
      return !category ? [] : isCategory(name)(category) ? [name] : [categoryKey(category)];
    });
  }
  return result;
}

// What phases there were before something was typed or removed
let phasesBefore = [];
function followPhases(before) {
  const now = new Map(allPhases(timeline()).map(({ id, phase }) => [phase, id]));
  const renamed = new Map(before.filter(({ id, phase }) => now.get(phase) !== id).map(({ id, phase }) => [id, now.get(phase) ?? '']));
  for (const [file, news] of Object.entries(files)) {
    if (isNewsFile(file) && renamed.has(news.phase)) news.phase = renamed.get(news.phase) || (published[file] ? asNow(file, published[file]).phase : '');
  }
}

/**
 * The phases or categories are as on the site again. → what this news has now.
 * names: what it had; here: [{ name, was }] before that; onSite: what it has on the site.
 */
function backOnSite(names, here, onSite) {
  const returned = onSite.filter((name) => !here.some(({ was }) => was === name));          // it was removed here
  const found = [...new Set([...names.flatMap((name) => here.find((item) => item.name === name)?.was ?? []), ...returned])];
  if (!found.length && names.length) return onSite;
  return found.length === onSite.length && onSite.every((name) => found.includes(name)) ? onSite : found;
}


// ---------- Categories of the news --------------------------------------------------------

const categoryList = () => files[CONTENT_FILES.categories];
const newsIn = (content) => Object.entries(content).filter(([file]) => isNewsFile(file)).map(([, news]) => news);
const newsWith = (category, content = files) => newsIn(content).filter((news) => news.categories.some((name) => isCategory(name)(category)));

/** A colour that no category has yet. */
const freeColor = (list) => CATEGORY_COLORS.find((color) => !list.some((category) => category.color === color));

/** Every category of the news is in the list, also those from an older draft or file. */
function adoptCategories(content, site = published) {
  markNames(content, site);
  const list = content[CONTENT_FILES.categories] = content[CONTENT_FILES.categories].filter(categoryKey);
  for (const news of newsIn(content)) {
    news.categories = [...new Set(news.categories.filter(Boolean).map((name) => {
      const renamed = !list.some(isCategory(name)) && list.find(({ was }) => was === categoryId(name));
      return renamed ? categoryKey(renamed) : name;
    }))];
    for (const hr of news.categories) if (!list.some(isCategory(hr))) list.push({ name: { hr, en: '' }, color: freeColor(list) ?? automaticColor(categoryId(hr)) });
  }
  markNames(content, site);
}

const isMagazine = (category) => category.was === MAGAZINE_CATEGORY;        // the phases are tied to its Croatian name
/** Like everything else: a new one always, a published one when nothing has it (`news`: except this one, which is open). */
const canRemoveCategory = (category, news = null) => !category.was || (!isMagazine(category) && newsWith(category).every((item) => item === news));

/** Takes categories out of the news. One that is left without any gets its categories from the site again. */
function leaveCategories(isGone) {
  for (const [file, news] of Object.entries(files)) {
    if (!isNewsFile(file) || !news.categories.some(isGone)) continue;
    news.categories = news.categories.filter((name) => !isGone(name));
    if (!news.categories.length && published[file]) Object.assign(news, (({ categories, phase }) => ({ categories, phase }))(asNow(file, published[file])));
    if (!news.categories.some((name) => categoryId(name) === MAGAZINE_CATEGORY)) news.phase = '';
  }
}

/** A news is gone: the categories that were made only for it go away too. */
function dropCategories(names) {
  files[CONTENT_FILES.categories] = categoryList().filter((category) => category.was || newsWith(category).length || !names.some((name) => isCategory(name)(category)));
}

function addCategory(news) {
  nameCategory(null);
  const category = { name: { hr: '', en: '' }, color: freeColor(categoryList()) ?? CATEGORY_COLORS[0] };
  categoryList().push(category);
  news.categories = [...news.categories, ''];
  nameCategory(category);
  changed();
}

function removeCategory(category) {
  if (naming?.category === category) naming = null; else nameCategory(null);
  const id = categoryId(categoryKey(category));
  files[CONTENT_FILES.categories] = categoryList().filter((other) => other !== category);
  leaveCategories((name) => categoryId(name) === id);
  changed({ now: true });
  if (id) removed();
}

// While a category is being named, the news that have it follow every letter
let naming = null;                            // { category, before: its names, members: [[news, index in its categories]] }

/** Begins to name this one; null: the naming is done. */
function nameCategory(category) {
  if (naming) endNaming();
  if (!category) return;
  const members = newsIn(files).flatMap((news) => news.categories.flatMap((name, i) => (isCategory(name)(category) ? [[news, i]] : [])));
  naming = { category, before: copy(category.name), members };
}

const followNaming = () => { for (const [news, i] of naming?.members ?? []) news.categories[i] = categoryKey(naming.category); };

function endNaming() {
  const { category, before, members } = naming;
  for (const lang of ['hr', 'en']) category.name[lang] = category.name[lang].trim();
  const key = categoryKey(category);
  const same = key && categoryList().find((other) => other !== category && isCategory(key)(other));
  if ((same || !key) && category.was) Object.assign(category.name, before);
  followNaming();
  naming = null;
  if ((same || !key) && !category.was) {       // nothing was written, or there is such a category already: then it is used
    files[CONTENT_FILES.categories] = categoryList().filter((other) => other !== category);
    if (same) for (const [news] of members) news.categories = [...new Set(news.categories.map((name) => (isCategory(name)(same) ? categoryKey(same) : name)))];
    else leaveCategories((name) => !name);
  }
  changed({ now: true });
  if (same) say(tr('Ta kategorija već postoji.'));
}


// ---------- Changes made on the page ------------------------------------------------------

const DRAWING = { width: 2, height: 1 };       // an SVG has no size of its own

const form = {
  changed: () => changed(),
  redraw: () => canvas.redraw(),
  close: () => canvas.close(),
  safely,
  issues: () => newestFirst(issues()),
  timeline,
  partners: () => files[CONTENT_FILES.partners],
  lang: () => preview.lang,
  translate: translated,
  fileUrl: urlOf,
  /** From the gallery. → files and paths for addImage() */
  choosePictures: ({ kind }, options) => choosePictures(pictures(kind), options),
  /** The most used on the site first. They stay in place while they are chosen. */
  categories: () => categoryList().map((category) => ({ category, count: newsWith(category, published).length })).sort((a, b) => b.count - a.count).map(({ category }) => category),
  inLanguage: (pair) => inLanguage(pair),
  namedCategory: () => naming?.category,
  nameCategory, addCategory, removeCategory, canRemoveCategory,
  /** Its Croatian name can't be changed. */
  isFixedCategory: isMagazine,
  /** `picture`: a file, or the path of a picture from the site. */
  async addImage(picture, { maxSize, folder = UPLOADS_FOLDER, photo }) {
    const fromSite = async (from) => { const path = await reuse(from, folder); return { path, ...(path.endsWith('.svg') ? DRAWING : await sizeOfPicture(urlOf(path))) }; };
    if (typeof picture === 'string') return fromSite(picture);
    const made = picture.type === 'image/svg+xml' && !photo ? { blob: picture, ...DRAWING }
      : await resizeImage(picture, { maxSize, quality: .85, type: photo ? 'image/jpeg' : 'image/webp' });
    const code = await codeOf(picture);
    const same = await sameOnSite(picture, code, made);
    if (same) return fromSite(same);
    const type = { 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/svg+xml': 'svg' }[made.blob.type] ?? 'png';
    return { path: addUpload(`${folder}/${code}.${type}`, made.blob), width: made.width, height: made.height };
  },
  show,
};

const canvas = createCanvas(frame, {
  form,
  locate,
  field: (place) => fieldAt(fields, place),
  folder: (place) => (isNewsFile(place.split('/')[0]) ? folderOf(place.split('/')[0]) : UPLOADS_FOLDER),
  lang: form.lang,
  version: () => shownVersion(),
  setLang,
  setVersion,
  hold(on) {
    preview.held = on;
    if (on) { clearTimeout(previewTimer); phasesBefore = allPhases(timeline()); return; }
    followPhases(phasesBefore);
    changed();
  },

  /** What the card is about: "Faza", "Rad", "Kontakt". */
  title(place) {
    const list = place.match(/^(.*)\/\d+(?=\/|$)/)?.[1];
    return (list && fieldAt(fields, list)?.one) ?? fieldAt(fields, place)?.title ?? fieldAt(fields, place)?.label;
  },
  /** "Broj 2": the item this value is in. */
  itemName(place) { const { owner, key } = locate(place.match(/^(.*\/\d+)\//)[1]); return nameOf(owner[key]) || tr('Novi broj'); },

  add(place, template) {
    const { owner, key } = locate(place);
    const item = fieldAt(fields, place).create(template);
    owner[key] ??= [];
    owner[key].push(item);
    if (isPartners(place)) {
      let n = 1;
      while (owner[key].some((partner) => partner.id === `novi${n}`)) n++;
      item.id = `novi${n}`;
    }
    preview.open = shownItem(`${place}/${owner[key].length - 1}`);
    changed({ now: true });
    return `${place}/${owner[key].length - 1}`;
  },
  /** A text that was taken away, such as the title of a section or the summary of a news, to be typed again. */
  addText(place) {
    const { owner, key } = locate(place);
    owner[key] = { hr: '', en: '' };
    changed({ now: true });
  },
  async addFiles(place, list) {
    const { owner, key } = locate(place);
    const { addImages } = fieldAt(fields, place);
    const file = place.split('/')[0];
    const folder = isNewsFile(file) ? folderOf(file) : UPLOADS_FOLDER;
    const added = [];
    for (const item of list) {
      if (addImages) { added.push((await form.addImage(item, { ...addImages, folder })).path); continue; }
      if (item.size > FILE_LIMIT) throw new Error(tr('„{name}” je prevelik: najviše 25 MB.', { name: item.name }));
      added.push({ file: addUpload(`${folder}/${safeFileName(item.name, await codeOf(item))}`, item), name: item.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim() });
    }
    owner[key] = [...(owner[key] ?? []), ...added];
    changed({ now: true });
  },
  itemsWith,
  move(place, step) {
    const items = itemsWith(place);
    const other = items[items.indexOf(place) + step];
    if (!other) return place;
    const [from, to] = [locate(place), locate(other)];
    [from.owner[from.key], to.owner[to.key]] = [to.owner[to.key], from.owner[from.key]];
    changed({ now: true });
    return other;
  },
  canRemove: (place) => canRemoveCategory(locate(place).owner[locate(place).key]),
  remove(place) {
    const { owner, key } = locate(place);
    if (owner === categoryList()) { removeCategory(owner[key]); return; }
    const phases = allPhases(timeline());
    if (isNewsFile(place)) { const { categories } = files[place]; delete files[place]; dropCategories(categories); }
    else if (!Array.isArray(owner)) {
      const field = fieldAt(fields, place);
      if (field.type === 'image') {                 // a picture, with its caption
        write(owner, key, '', field.optional);
        delete owner[field.part];
        if (owner.caption) owner.caption = { hr: '', en: '' };
      } else delete owner[key];                     // the title of a section, the summary of a news
    } else {
      owner.splice(key, 1);
      const list = place.replace(/\/\d+$/, '');
      const at = locate(list);
      if (!owner.length && fieldAt(fields, list).optional) delete at.owner[at.key];
      followPhases(phases);
    }
    changed({ now: true });
    removed();
  },
  removed,
  setLook(place, template) {
    const { owner, key } = locate(place);
    const lost = template !== owner[key].template && owner[key].photo && !('photo' in inLook(owner[key], template));
    owner[key] = inLook(owner[key], template);
    changed({ now: true });
    if (lost) removed(tr('Fotografija je uklonjena.'));
  },
  openNews: (id) => show('article.html', '#main', `${id}.md`),
  /** A link to another page of the site opens that page here; any other one in a new tab. */
  follow(href) {
    const { origin, pathname, search, hash } = new URL(href, new URL('../', location.href));
    const file = pathname.split('/').pop() || 'index.html';            // "./" is the home page
    const page = origin === location.origin && PAGES.find(([id]) => id === file)?.[0];
    if (page) show(page, hash || '#main', null, search.replace('?', '&'));
    else if (/^https?:/.test(href)) window.open(href, '_blank', 'noopener');
  },
  translate: translated,
  translatePage: () => safely(() => translatePage()),
  shortcut,
  closed() { button.setAttribute('aria-expanded', 'false'); namePartners(); nameCategory(null); },
});

function removed(text = tr('Uklonjeno.')) { say(text, [tr('Vrati'), undo]); }

/** Something that went wrong is said in a few plain words. */
async function safely(action) {
  try { await action(); } catch (error) { console.error(error); say(error.message); }
}

let sayTimer;
/** A short message at the bottom, with a button if something can be done about it. `time`: 0 = until the next one. */
function say(text, [label, action] = [], time = label ? 8000 : 4000) {
  const toast = $('[data-toast]');
  toast.replaceChildren(text, ...(label ? [h('button', { type: 'button', onclick: () => { toast.hidden = true; action(); } }, label)] : []));
  toast.hidden = false;
  clearTimeout(sayTimer);
  if (time) sayTimer = setTimeout(() => { toast.hidden = true; }, time);
}


// ---------- Translation ----------------------------------------------------------------

/** What stays Croatian: titles of the papers, and the names of the school and the partners (prijevod.js knows more of them). */
const names = () => ({
  titles: issues().flatMap((issue) => issue.articles ?? []).map((article) => article.title).filter(Boolean),
  institutions: [files[CONTENT_FILES.settings].contact?.name, ...files[CONTENT_FILES.partners].map((partner) => partner.name)].filter(Boolean),
});

/** A text of the site; bold and italic words stay so (`rich`: the text can have them). */
async function translated(text, from, to, rich) {
  const element = h('p');
  element.innerHTML = rich ? richText(text) : escapeHtml(text);
  await translateElements([element], { from, to, ...names() });
  return quotes(rich ? toInline(element) : element.textContent.replace(/\s+/g, ' ').trim(), to);
}

/** Every text in both languages that is in the content: [{ place, owner, key, hr, en }]. */
function pairsIn(value, place) {
  if (value === null || typeof value !== 'object') return [];
  return Object.entries(value).flatMap(([key, part]) => (part && typeof part === 'object' && 'hr' in part ? [{ place: `${place}/${key}`, owner: value, key, ...part }] : pairsIn(part, `${place}/${key}`)));
}

/** What is open has a whole version in the other language: a news, or the page "O projektu". */
const openFile = () => preview.news ?? CONTENT_FILES.about;
const otherLanguage = (lang) => (lang === 'hr' ? 'en' : 'hr');
/** It opens in the language the site is set to: in it a news is written first, and the other version is translated from it. */
const shownVersion = () => preview.version ?? preview.lang;

/**
 * Its texts, to be translated into `to`.
 * isMissing: there is no translation, or only an automatic one of an older text;
 * byHand: the translation was written by hand since the last publishing.
 */
function textsOf(file, to) {
  const from = otherLanguage(to);
  // The pairs that belong together: made by the automatic translation, or as they were published
  const automaticPairs = [...automatic].map(([en, hr]) => ({ hr, en }));
  const publishedPairs = pairsIn(published[file] ?? null, file);
  return pairsIn(files[file] ?? null, file).filter((text) => text[from]).map((text) => {
    const isSame = (pair) => pair?.[to] === text[to];
    const made = automaticPairs.find(isSame);
    const pair = isSame(made) || made?.[from] === text[from] ? made : publishedPairs.findLast(isSame);
    const isMissing = !text[to] || (text[to] === text[from] && !isSame(made)) || (isSame(pair) && pair[from] !== text[from]);
    return { ...text, isMissing, byHand: !!text[to] && !isSame(pair) };
  });
}

/** What the page offers over the texts (languageRow in lib/edit.js). The first version isn't translated, unless there is nothing in it. */
function versionsOf(file) {
  const shown = shownVersion();
  const other = otherLanguage(shown);
  const texts = textsOf(file, shown);
  return {
    shown,
    other,
    hasOther: texts.length > 0,
    canTranslate: texts.length > 0 && (shown !== preview.lang || !textsOf(file, other).length),
    isDone: !texts.some(({ isMissing }) => isMissing),
  };
}

let isTranslating = false;
/**
 * Fills in the version that is open: what has no translation yet, or only an old one; if there is no such text, all of it again.
 * `chosen`: only these places.
 */
async function translatePage(chosen) {
  if (isTranslating) return;
  canvas.close();
  const to = shownVersion();
  const from = otherLanguage(to);
  const file = openFile();
  const texts = textsOf(file, to);
  const missing = texts.filter(({ isMissing }) => isMissing);
  const wanted = chosen ? texts.filter(({ place }) => chosen.includes(place)) : missing.length ? missing : texts;
  if (!wanted.length) return;

  const isLong = ({ place }) => fieldAt(fields, place).type === 'article';
  const hasMarks = ({ place }) => isRich(fieldAt(fields, place));
  const [long, rich, short] = [wanted.filter(isLong), wanted.filter(hasMarks), wanted.filter((text) => !isLong(text) && !hasMarks(text))];
  // In documents of their own, so their pictures are not loaded
  const bodies = long.map((text) => new DOMParser().parseFromString(renderMarkdown(text[from], { keepSource: true }), 'text/html').body);
  const lines = rich.map((text) => { const line = h('p'); line.innerHTML = richText(text[from]); return line; });
  const options = { from, to, ...names() };
  isTranslating = true;
  say(tr('Prevodim…'), [], 0);
  let results;
  try {
    [results] = await Promise.all([
      translateTexts(short.map((text) => text[from]), options),
      translateElements(bodies.flatMap((body) => $$('p, li, h2, h3', body)).concat(lines), options),
    ]);
  } finally { isTranslating = false; }

  const content = files[file];
  if (!content) { $('[data-toast]').hidden = true; return; }            // removed meanwhile
  const done = [...short.map((text, i) => [text, results[i]]), ...long.map((text, i) => [text, quotes(toMarkdown(bodies[i]), to)]), ...rich.map((text, i) => [text, quotes(toInline(lines[i]), to)])];
  for (const [{ place, ...text }, translation] of done) {
    const { owner, key } = locate(place);
    if (owner?.[key]?.[from] !== text[from]) continue;                   // changed, moved or removed meanwhile
    const pair = { hr: text.hr, en: text.en, [to]: translation };
    owner[key] = pair;
    automatic.set(pair.en, pair.hr);
  }
  changed({ now: true });

  const byHand = textsOf(file, to).filter((text) => text.byHand).map(({ place }) => place);
  const what = [...new Set(byHand.map((place) => labelOf(fieldAt(fields, place)).toLowerCase()))];
  if (byHand.length) say(tr('Prevedeno. Ostalo je kako ste sami napisali: {what}.', { what: what.join(', ') }), [tr('Prevedi i to'), () => safely(() => translatePage(byHand))]);
  else say(tr('Prevedeno. Pročitajte prijevod i popravite što treba.'), [tr('Vrati'), undo]);
}


// ---------- Undo -----------------------------------------------------------------------

const past = [];
const future = [];
let present;

/** Remembers the content as it is now; typing a word is one step, not one for every letter. */
function remember() {
  if (naming && !categoryKey(naming.category)) return;           // nothing is written yet
  const now = JSON.stringify(files);
  if (now === present) return;
  if (present) { past.push(present); future.length = 0; }
  if (past.length > 200) past.shift();
  present = now;
  drawMenu();
}

function step(from, to) {
  closePage();
  remember();
  if (!from.length) return;
  to.push(present);
  present = from.pop();
  files = JSON.parse(present);
  changed({ now: true });
  if (preview.news && !files[preview.news]) show('news.html', '#main');
}
const undo = () => step(past, future);
const redo = () => step(future, past);
/** Ends what is being edited; the menu and the list of changes stay open. */
const closePage = () => { if (!isLive || !canvas.isOpen(button)) canvas.close(); };


// ---------- The menu ---------------------------------------------------------------------

const icon = (path) => { const box = h('span', { 'aria-hidden': 'true' }); box.innerHTML = `<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${path}</svg>`; return box; };
let savedAt = '';
let isLive = false;                           // the card that is open shows the content as it is now

function openMenu() {
  const entry = (label, open, note) => h('button', { type: 'button', class: 'menu__entry', onclick: open }, label, note && h('b', {}, note), h('i', { 'aria-hidden': 'true' }));
  const small = (title, path, onclick, props = {}) => h('button', { type: 'button', title, 'aria-label': title, onclick, ...props }, icon(path));
  const device = (name, title, path) => small(title, path, () => { preview.device = name; layoutPreview(); canvas.redraw(); }, { 'aria-pressed': String(preview.device === name) });
  canvas.openPop({
    anchor: button,
    build: () => {
      const changes = ownChanges();
      const page = preview.page === 'article.html' ? 'news.html' : preview.page;
      const onNews = page === 'news.html';
      return [h('div', { class: 'menu' },
        h('div', { class: 'tabs', role: 'group', 'aria-label': tr('Stranica') }, PAGES.map(([id, name]) => h('button', { type: 'button', 'aria-pressed': String(id === page), onclick: () => { show(id, '#main'); canvas.redraw(); } }, tr(name)))),
        onNews && h('button', { type: 'button', class: 'btn menu__new', onclick: startNews }, `＋ ${tr('Nova vijest')}`),
        h('div', { class: 'menu__list' },
          onNews && startedNews().filter((file) => file !== preview.news).slice(0, 5).map((file) => entry(h('span', {}, inLanguage(files[file].title) ? tr('Nastavi „{name}”', { name: inLanguage(files[file].title) }) : tr('Nastavi vijest bez naslova')), () => { canvas.close(); show('article.html', '#main', file); })),
          changes.length > 0 && entry(tr('Izmjene'), openChanges, changes.length),
          finished.length > 0 && entry(tr('Povijest izmjena'), openHistory),
          entry(tr('Boje'), openColors),
          entry(tr('Svi tekstovi'), openTexts)),
        h('div', { class: 'menu__row' },
          h('div', { class: 'tabs' },
            small(tr('Poništi (Ctrl + Z)'), '<path d="M9 14 4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3"/>', undo, { disabled: !past.length }),
            small(tr('Ponovi (Ctrl + Y)'), '<path d="m15 14 5-5-5-5M20 9H10a6 6 0 0 0 0 12h3"/>', redo, { disabled: !future.length })),
          innerWidth >= 500 && h('div', { class: 'tabs' },
            device('desktop', tr('Računalo'), DEVICES.desktop),
            device('mobile', tr('Mobitel'), DEVICES.mobile))),
        h('div', { class: 'menu__row' },
          h('button', { type: 'button', class: 'btn', title: tr('Nastavite rad s drugog računala'), onclick: () => picker.click() }, tr('Učitaj')),
          h('button', { type: 'button', class: 'btn btn--primary', disabled: !changes.length, onclick: () => safely(finish) }, tr('Završi'))),
        savedAt && changes.length > 0 && h('p', { class: 'hint' }, tr('Spremljeno u ovom pregledniku u {time}', { time: savedAt })))];
    },
  });
  isLive = true;
  button.setAttribute('aria-expanded', 'true');
}

/** The number on the button, and the menu if it is open. */
function drawMenu() {
  const changes = ownChanges();
  const count = $('[data-count]');
  count.textContent = changes.length || '';
  count.classList.toggle('is-warning', changes.some(isConflict));
  if (isLive && canvas.isOpen(button)) canvas.redraw();
}

const openCard = ({ live = false, ...options }) => { canvas.openPop({ anchor: button, back: openMenu, ...options }); isLive = live; };
const openColors = () => openCard({ title: tr('Boje'), build: () => ['colors', 'colors/theme', 'colors/themeDark'].map((key) => {
  const place = `${CONTENT_FILES.settings}/${key}`;
  const { owner, key: name } = locate(place);
  return fieldElement({ ...fieldAt(fields, place), key: name }, owner, form);
}) });
const openTexts = () => openCard({ title: tr('Svi tekstovi'), wide: true, build: () => fieldElement({ key: '', type: 'texts' }, files[CONTENT_FILES.texts], form) });

function startNews() {
  // One that was opened and left untouched is used again
  const untouched = startedNews().find((file) => newsKey(file, files[file]) === newsKey(file, { ...emptyNews(), date: files[file].date }));
  const file = untouched ?? `${newId()}.md`;
  files[file] = emptyNews();
  changed();
  show('article.html', '#main', file);
  canvas.close();
  openWhenReady(`${file}/title`);
}


// ---------- The list of changes --------------------------------------------------------------

const MONTHS = (value) => new Date(`${value}-15T12:00`).toLocaleDateString(locale(), { month: 'long', year: 'numeric' });
const labelOf = (field) => (field?.label ?? field?.title ?? '').split(':')[0];

/** How a value is called in the list of changes. */
function shownValue(place, value) {
  if (fieldAt(fields, place)?.type === 'part') return partShown(place, value);
  if (value == null || value === '') { const { optional } = fieldAt(fields, place) ?? {}; return typeof optional === 'string' ? optional : ''; }      // "još traje"
  const field = fieldAt(fields, place);
  switch (field?.type) {
    case 'image': return h('img', { src: form.fileUrl(value), alt: '' });
    case 'month': return MONTHS(value);
    case 'date': return new Date(`${value}T12:00`).toLocaleDateString(locale(), { day: 'numeric', month: 'long', year: 'numeric' });
    case 'choice': return field.options.find(([id]) => id === value)?.[1] ?? value;
    case 'color': return h('span', { class: 'swatch' }, h('i', { style: `background: ${value}` }), value);
    case 'phase': return inLanguage([...allPhases(timeline()), ...allPhases(published[CONTENT_FILES.timeline])].find(({ id }) => id === value)?.phase.title ?? { hr: value });
    default: return null;
  }
}

/** The picture as it is seen in its frame. */
function partShown(place, value) {
  const { image, ratio, initial = '50% 50%' } = fieldAt(fields, place);
  const picture = locate(place).owner?.[image];
  return picture && h('span', { class: 'change__part', style: `aspect-ratio: ${ratio}` }, h('img', { src: form.fileUrl(picture), alt: '', style: partCss(value || initial) }));
}

const short = (text) => (text.length > 70 ? `${text.slice(0, 70).replace(/\s\S*$/, '')}…` : text);
const nameOf = (item) => {
  if (item === null || typeof item !== 'object') return String(item ?? '');
  if (item.articles || item.phases) return inLanguage(issueTitle(item));                       // an issue, in the journal or in "Tijek"
  if (item.schoolYear) return short([item.schoolYear, item.people?.join(', ')].filter(Boolean).join(': '));      // of a partner
  const value = [item.title, item.name, item.label, item.quote, item.author, item.text, item].find((part) => part && (typeof part === 'string' || part.hr || part.en)) ?? lookName(item.template);
  const text = typeof value === 'string' ? value : inLanguage(value);
  return short(value === item.quote || value === item.text ? plainText(text) : text);
};

/** "Faza „Mentoriranje u školi”: Opis" */
function whatChanged({ place, kind, lang, what: said }) {
  if (said) return said;
  const [file, ...path] = place.split('/');
  const language = lang && lang !== preview.lang ? ` (${tr(lang === 'en' ? 'engleski' : 'hrvatski')})` : '';
  // "Partner „PMF”, 2025./2026.": its school years, and the people in one of them
  if (file === CONTENT_FILES.partners && path[1] === 'years') {
    const partner = files[file][path[0]];
    const year = path.length > 3 && partner?.years?.[path[2]]?.schoolYear;
    return `${tr('Partner')}${tr(' „{name}”', { name: nameOf(partner) })}${year ? `, ${year}` : ''}`;
  }
  // "Izbornik: „Partneri” (engleski)"
  if (file === CONTENT_FILES.texts) {
    const hr = (files[file][path[0]] ?? published[file][path[0]])?.hr;
    return `${tr(TEXT_GROUPS.find(({ id }) => id === path[0]?.split('.')[0])?.title ?? 'Tekst')}${hr ? `:${tr(' „{name}”', { name: short(plainText(hr)) })}` : ''}${language}`;
  }
  // A paper, a phase…: the last list it is in. In sections the section is named.
  const isIndex = (part) => /^\d+$/.test(part);
  const at = path[0] === 'sections' ? path.findIndex(isIndex) : path.findLastIndex(isIndex);
  const list = at >= 0 && fieldAt(fields, [file, ...path.slice(0, at)].join('/'));
  const field = fieldAt(fields, place);
  if (kind === 'moved' || kind === 'removed') return field?.one ?? labelOf(field);
  if (!list) return `${labelOf(field)}${language}`;
  const { owner, key } = locate([file, ...path.slice(0, at + 1)].join('/'));
  const name = nameOf(owner?.[key]);
  const isIssue = at === 0 && [CONTENT_FILES.issues, CONTENT_FILES.timeline].includes(file);
  if (at === path.length - 1) return isIssue ? tr('Novi broj') : list.one ?? labelOf(list);
  const isName = at === path.length - 2 && ['title', 'name'].includes(path.at(-1));
  const what = labelOf(field) || fieldAt(fields, place.replace(/\/\d+$/, ''))?.one;        // a whole item of a list in an item
  if (isIssue) return `${name || tr('Novi broj')}: ${what}${language}`;
  return `${list.one}${name && !isName ? tr(' „{name}”', { name }) : ''}: ${what}${language}`;
}

function changeRow(change) {
  const { kind, place, before, after, lang } = change;
  const type = fieldAt(fields, place)?.type;
  const content = () => {
    if (kind === 'moved') {
      // The issues and their timelines are shown the newest first
      const onPage = (index, size) => ([CONTENT_FILES.issues, CONTENT_FILES.timeline].includes(place) ? size - index : index + 1);
      return change.moved.map(({ item, from, to }) => {
        const where = { name: nameOf(item) || tr('prazno'), to: onPage(to, change.sizes[1]), from: onPage(from, change.sizes[0]) };
        return typeof item === 'string' && /\/(gallery|photos)$/.test(place)
          ? h('p', {}, h('img', { src: form.fileUrl(item), alt: '' }), tr('Sada je na {to}. mjestu (prije na {from}.)', where))
          : h('p', {}, tr('„{name}” je sada na {to}. mjestu (prije na {from}.)', where));
      });
    }
    if (kind !== 'changed') {
      const value = kind === 'added' ? after : before;
      const picture = typeof value === 'string' ? type === 'image' || /\/(gallery|photos)$/.test(place) ? value : null : value.image ?? value.logo ?? value.photo;
      return h(kind === 'added' ? 'ins' : 'del', {}, picture ? h('img', { src: form.fileUrl(picture), alt: '' }) : null, picture === value ? null : h('span', {}, nameOf(value) || tr('prazno')));
    }
    if (type === 'article') return articleDifference(before, after);
    const [was, is] = [shownValue(place, before), shownValue(place, after)];
    if (isRich(fieldAt(fields, place))) return richDifference(before ?? '', after ?? '');
    if (was === null || is === null) return textDifference(String(before ?? ''), String(after ?? ''));
    return [was && h('del', {}, was), is && h('ins', {}, is)];
  };
  return h('li', {}, h('button', { type: 'button', class: 'change', title: tr('Pokaži na stranici'), onclick: () => goTo(place, { lang }) },
    h('strong', {}, whatChanged(change)), h('div', { class: 'change__text' }, content())));
}

const openedParts = new Set();
function openChanges() {
  if (ownChanges().length === 1) openedParts.add(ownChanges()[0]);
  openCard({
    title: tr('Izmjene'), wide: true, live: true,
    build: () => {
      const changes = ownChanges();
      if (!changes.length) return h('p', { class: 'hint' }, tr('Nema izmjena.'));
      return h('div', { class: 'changes' }, changes.map((file) => {
        const isNew = !(file in published);
        const list = () => (isRemoved(file)
          ? [{ kind: 'removed', place: file, before: published[file], what: tr('Vijest') }]
          : differences(published[file] ?? emptyNews(), files[file], file).filter((change) => !(isNew && change.place.endsWith('/date'))));
        const details = h('details', { open: openedParts.has(file), ontoggle: () => {
          if (details.open) { openedParts.add(file); fill(); } else openedParts.delete(file);
          canvas.place();
        } }, h('summary', {}, h('span', {}, partName(file), isNew && h('em', {}, tr('novo')), isRemoved(file) && h('em', { class: 'is-removed' }, tr('briše se')))));
        const fill = () => { if (details.childElementCount === 1) details.append(h('ul', {}, list().map(changeRow))); };
        if (details.open) fill();
        return h('section', {}, details,
          h('button', { type: 'button', class: 'btn btn--small', onclick: () => discard(file) }, tr(isConflict(file) ? 'Uzmi objavljeno' : 'Odbaci')),
          isConflict(file) && h('p', { class: 'hint hint--warn' }, tr('Isto je u međuvremenu promijenjeno i na stranici.'), ' ', h('button', { type: 'button', class: 'link', onclick: () => { bases[file] = copy(published[file]); changed(); drawMenu(); } }, tr('Zadrži moje'))));
      }));
    },
  });
}

/** Back to what is on the website; what isn't published yet goes away. What is tied to it goes back too. */
function discard(file) {
  const names = files[file]?.categories ?? [];
  const phases = allPhases(timeline()).map(({ id, phase }) => ({ name: id, was: phase.was }));
  const categories = categoryList().map((category) => ({ name: categoryId(categoryKey(category)), was: category.was }));
  if (published[file]) files[file] = asNow(file, published[file]); else delete files[file];

  if (isNewsFile(file)) dropCategories(names);
  for (const [name, news] of Object.entries(files).filter(([other]) => isNewsFile(other))) {
    const site = published[name];
    if (file === CONTENT_FILES.timeline) [news.phase = ''] = backOnSite([news.phase].filter(Boolean), phases, [site?.phase].filter(Boolean));
    if (file === CONTENT_FILES.categories) {
      const nameOn = (id) => site?.categories.find((other) => categoryId(other) === id) ?? categoryKey(categoryList().find(({ was }) => was === id));
      news.categories = backOnSite(news.categories.map(categoryId), categories, (site?.categories ?? []).map(categoryId)).map(nameOn);
      if (!news.categories.some((other) => categoryId(other) === MAGAZINE_CATEGORY)) news.phase = '';
    }
  }
  adoptCategories(files);
  changed({ now: true });
  if (preview.news && !files[preview.news]) show('news.html', '#main');
  say(tr('Odbačeno.'), [tr('Vrati'), undo]);
}


// ---------- The page ------------------------------------------------------------------------

/** Opens a page (`news`: the file of the news for article.html; `query`: chosen filters of the news) and scrolls to a section. */
function show(page, target, news = null, query = '') {
  if (page === 'article.html') news ??= Object.keys(files).filter(isNewsFile).sort().at(-1);
  const moved = preview.target !== target;
  preview.target = target;
  if (preview.page === page && preview.news === news && preview.query === query) {
    if (preview.ready && (moved || target === '#main')) canvas.scrollTo(target);
    return;
  }
  Object.assign(preview, { page, news, query, version: null, ready: false });
  frame.src = `../${page}?pregled${news ? `&id=${encodeURIComponent(idOf(news))}` : ''}${query}`;
}

const send = (message) => frame.contentWindow.postMessage(message, location.origin);

function sendContent() {
  clearTimeout(previewTimer);
  if (!preview.ready || preview.held) return;
  // New pictures are only in this browser, so the page gets their temporary addresses
  const withFiles = (value) => JSON.parse(JSON.stringify(value), (key, part) => {
    if (uploads.has(part)) return uploads.get(part).url;
    return part === '' && key === 'logo' ? NO_PICTURE : part;
  });
  const content = withFiles(Object.fromEntries(Object.entries(files).filter(([file]) => !isNewsFile(file))));
  for (const file of [CONTENT_FILES.issues, CONTENT_FILES.timeline]) for (const item of content[file]) item.isNew = !published[file].some(({ id }) => id === item.id);       // can be removed

  const sizeOf = (path) => uploads.get(path)?.blob.size ?? sizes.get(path);
  // Those without a word are only in the list of news, where they can be continued
  const started = startedNews().reverse();
  const news = Object.entries(files).filter(([file, item]) => isNewsFile(file) && (file === preview.news || preview.page === 'news.html' || !isEmptyNews(item)))
    .map(([file, item]) => ({ ...withFiles(toSite(file, item, categoryList(), sizeOf)), startedAs: started.indexOf(file) + 1 }))
    .sort((a, b) => b.date.localeCompare(a.date) || a.id.localeCompare(b.id));

  const labels = { ...pageWords(), ...Object.fromEntries([...fields].map(([place, field]) => [place, field.type === 'list' ? field.add : field.label])),
    ...Object.fromEntries([...fields].filter(([, field]) => field.empty).map(([place, field]) => [`${place}?`, field.empty])) };
  send({ type: 'content', site: siteData(content), news, labels, lang: preview.lang, open: preview.open, versions: versionsOf(openFile()) });
  preview.open = null;
  frame.contentDocument.documentElement.lang = preview.lang;
}

/** The language the site is set to (the flags); the editor speaks it too. */
function useLanguage(lang) {
  preview.lang = lang;
  preview.version = null;
  setLanguage(lang);
  fields = fieldsOf(partsOf());
  document.documentElement.lang = lang;
  button.setAttribute('aria-label', tr('Izbornik Editora'));
  button.title = tr('Izbornik (možete ga pomaknuti)');
  if (preview.ready) canvas.relabel();
}

function setLang(lang) {
  closePage();
  $('[data-toast]').hidden = true;            // it is in the language that was shown until now
  useLanguage(lang);
  rememberPage();
  sendContent();
}

/** The other version of the open news or of "O projektu"; everything around it stays in the language of the site. */
function setVersion(lang) {
  closePage();
  preview.version = lang === preview.lang ? null : lang;
  rememberPage();
  sendContent();
}

/** After a refresh the editor opens where it was. */
function rememberPage() {
  const { page, news, lang, version } = preview;
  try { sessionStorage.setItem(PLACE, JSON.stringify({ page, news, lang, version })); } catch { /* storage blocked */ }
}
function lastPage() {
  try {
    const { page, news, lang, version } = JSON.parse(sessionStorage.getItem(PLACE));
    if (news ? files[news] : PAGES.some(([id]) => id === page)) return { page, news, lang, version };
  } catch { /* nothing remembered */ }
  return {};
}

window.addEventListener('message', (event) => {
  if (event.origin !== location.origin || event.data?.type !== 'preview-ready') return;
  // With Back and Forward in the browser the page changes without show()
  const address = new URL(frame.contentWindow.location.href);
  const news = address.searchParams.get('id') ? `${address.searchParams.get('id')}.md` : null;
  if (news && !files[news]) { preview.page = null; show('news.html', '#main'); return; }
  const page = address.pathname.split('/').pop() || 'index.html';
  if (page !== preview.page || news !== preview.news) preview.version = null;
  Object.assign(preview, { page, news, ready: true });
  rememberPage();
  document.documentElement.dataset.ready = '';
  canvas.attach();
  sendContent();
  if (preview.target && preview.target !== '#main') canvas.scrollTo(preview.target);
});

/** Where on the site a value is seen. */
function whereIs(place) {
  const [file, key] = place.split('/');
  if (isNewsFile(file)) return files[file] ? { page: 'article.html', target: '#main', news: file } : { page: 'news.html', target: '#main' };
  const group = file === CONTENT_FILES.texts && TEXT_GROUPS.find(({ id }) => id === key?.split('.')[0]);
  const { page, target } = group || findPart(file);
  return { page, target };
}

let going = 0;
/** Shows a value on the page, in its version if it has one; `open`: the first of these places that is there opens for editing. */
async function goTo(place, { lang, open } = {}) {
  const turn = ++going;                        // a newer click takes over
  const [file, ...path] = place.split('/');
  preview.open = shownItem(place);
  if (preview.open) sendContent();
  const { page, target, news } = whereIs(place);
  if (preview.page !== page || (news && preview.news !== news)) show(page, null, news);
  if (lang && lang !== shownVersion() && (news || file === CONTENT_FILES.about)) setVersion(lang);
  await wait(160);
  for (let i = 0; i < 40 && turn === going; i++) {
    if (preview.ready && (!path.length || (open ? canvas.showPlace(open) : canvas.point(place)))) break;
    await wait(80);
    if (i === 39) path.length = 0;
  }
  if (!path.length && turn === going) canvas.scrollTo(target);
}

async function openWhenReady(place) {
  for (let i = 0; i < 60; i++) { await wait(80); if (preview.ready && canvas.showPlace([place])) return; }
}


// ---------- Draft (kept in this browser) ------------------------------------------------

let saveTimer;
let previewTimer;
let isFinished = false;                       // the real page is opening: nothing is kept any more

/** After every change. `now`: show it on the page at once (something was added, moved or removed). */
function changed({ now = false } = {}) {
  followNaming();
  for (const file of new Set([...Object.keys(files), ...Object.keys(published), ...Object.keys(bases)])) {
    if (!isChanged(file)) delete bases[file]; else if (!(file in bases)) bases[file] = published[file] ? copy(published[file]) : null;
  }
  if (!$('[data-toast] button')) $('[data-toast]').hidden = true;

  clearTimeout(previewTimer);
  if (now) { sendContent(); remember(); drawMenu(); } else previewTimer = setTimeout(sendContent, 120);
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => { remember(); save(); }, 400);
  const count = $('[data-count]');
  if (!now) count.textContent = ownChanges().length || '';
}

/** Everything that isn't on the site yet; null: a news that is to be deleted. */
function myChanges() {
  const started = startedNews();
  const isStarted = (file) => started.includes(file) || (hasSections(file) && canonical(files[file]) !== canonical(published[file]));      // also sections without a word
  const names = new Set([...changedFiles(), ...Object.keys(files).filter(isStarted)]);
  return { files: Object.fromEntries([...names].map((file) => [file, files[file] ?? null])), bases: { ...bases } };
}

async function save() {
  if (isFinished) return;
  await saveDraft({
    ...copy(myChanges()),
    uploads: usedUploads().map(([path, { blob }]) => [path, blob]),
    automatic: [...automatic],
  }, DRAFT);
  savedAt = new Date().toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit' });
}

/** Content from a draft or a file, tied to what is here. */
function converted(file, content, timelines = [timeline(), published[CONTENT_FILES.timeline]]) {
  if (!content) return content;
  if (file === CONTENT_FILES.texts) return Object.fromEntries(Object.entries(content).filter(([key]) => key in published[file]));       // without those that the site doesn't use any more
  if (file === CONTENT_FILES.categories || file === CONTENT_FILES.timeline) { const own = copy(content); markNames({ [file]: own }); return own; }
  if (!isNewsFile(file)) return content;
  const { summary, ...news } = content;                        // an empty one was in every news before 26 December 2026
  return { gallery: [], sections: [], ...news, ...(hasContent(summary) && { summary }), phase: timelines.map((list) => matchPhase(list, content.phase)?.id).find(Boolean) ?? '' };      // every part, also in a news of a draft from before
}

/**
 * Drafts and files from before 21 December 2026 have the people of the partners with the issues, by issue; now
 * every partner has them itself, by school years (lib/journal.js). `set`: the files of a draft or of a loaded file,
 * changed in place; `partners`: the partners as they are here, for those that the set doesn't have.
 */
function peopleToPartners(set, partners) {
  const issues = set[CONTENT_FILES.issues] ?? [];
  if (!issues.some((issue) => issue.partners) && !set[CONTENT_FILES.partners]?.some((partner) => !partner.years)) return;
  const list = set[CONTENT_FILES.partners] ??= copy(partners);
  const add = (partner, schoolYear, names = []) => {
    let year = partner.years.find((other) => other.schoolYear === schoolYear);
    if (!year) partner.years.push(year = { schoolYear });
    const people = year.people ?? [];
    for (const name of names) if (!people.some((other) => personKey(other) === personKey(name))) people.push(name);
    if (people.length) year.people = people;
  };
  for (const partner of list) {
    partner.years ??= copy(partners.find(({ id }) => id === partner.id)?.years ?? []);
    for (const issue of issues) if (issue.partners?.[partner.id]) add(partner, issue.schoolYear || thisSchoolYear(), issue.partners[partner.id]);
    if (partner.people) add(partner, thisSchoolYear(), partner.people);           // in no issue yet
    delete partner.people;
    partner.years.sort((a, b) => a.schoolYear.localeCompare(b.schoolYear));
  }
  for (const issue of issues) delete issue.partners;
}

/**
 * Drafts and files from before 24 December 2026 have the name of an issue ("Broj 3", "Issue 3") and a school year
 * that was typed; now only the number is kept, and the year is chosen. `set`: as above, changed in place.
 */
function namesToNumbers(set) {
  for (const file of [CONTENT_FILES.issues, CONTENT_FILES.timeline]) {
    if (!set[file]) continue;
    set[file] = set[file].map((issue) => {
      if (!('title' in issue)) return issue;
      const { id, title, schoolYear, ...rest } = issue;
      const start = Number(schoolYear?.match(/\d{4}/)?.[0]);
      return { id, number: Number(`${title?.hr} ${title?.en}`.match(/\d+/)?.[0]) || '', schoolYear: start ? `${start}./${start + 1}.` : '', ...rest };
    });
  }
}

/** Puts my changes over what is published. Somebody may have published something since. */
function takeChanges(draft) {
  const { files: changes = {}, bases: before = {} } = draft;
  for (const set of [changes, before]) { namesToNumbers(set); peopleToPartners(set, published[CONTENT_FILES.partners]); }
  // The content first: news are tied to the phases in it
  for (const file of Object.keys(changes).sort((a, b) => isNewsFile(a) - isNewsFile(b))) {
    const mine = converted(file, changes[file]);
    const base = converted(file, before[file], [published[CONTENT_FILES.timeline], timeline()]);
    if (changes[file] === null) { if (published[file]) { delete files[file]; bases[file] = base ?? copy(published[file]); } continue; }
    if (!mine) continue;
    if (!base || !published[file]) { files[file] = mine; bases[file] = base ?? null; continue; }
    const { value, clean } = merge(base, mine, published[file]);
    files[file] = copy(value);                 // never the published object itself: then a change would change both
    bases[file] = clean ? copy(published[file]) : base;
  }
  adoptCategories(files);
}

async function restore() {
  const draft = await loadDraft(DRAFT);
  for (const [path, blob] of draft?.uploads ?? []) {
    // Into memory: in Firefox a file from the draft can't be read any more once the draft is saved again
    const data = await blob.arrayBuffer().catch(() => null);
    if (data) addUpload(path, new Blob([data], { type: blob.type }));
  }
  for (const [en, hr] of draft?.automatic ?? []) automatic.set(en, hr);
  if (draft) takeChanges(draft);
  adoptCategories(files);
}

let checkedAt = 0;
/** The editor stays open while the site is published again: the changes are then compared with the new one. */
async function checkPublished() {
  if (document.hidden || isFinished || !preview.ready || Date.now() - checkedAt < 10_000) return;
  checkedAt = Date.now();
  const fresh = await loadPublished().catch(() => null);
  if (!fresh || canonical(fresh) === canonical(published)) return;
  const isCard = isLive && canvas.isOpen(button);                              // the menu and the list of changes only show the content
  if ((canvas.isBusy() && !isCard) || isTranslating) { checkedAt = 0; return; }           // the next time
  const mine = copy(myChanges());
  published = fresh;
  files = copy(published);
  for (const file of Object.keys(bases)) delete bases[file];
  takeChanges(mine);
  past.length = future.length = 0;
  present = JSON.stringify(files);
  changed({ now: true });
  if (preview.news && !files[preview.news]) show('news.html', '#main');
}
document.addEventListener('visibilitychange', () => safely(checkPublished));
addEventListener('focus', () => safely(checkPublished));

// ---------- Finish ----------------------------------------------------------------------

const ordered = (file) => (file === CONTENT_FILES.issues
  ? issues().map((issue) => Object.fromEntries(Object.entries(issue).sort(([a], [b]) => ISSUE_KEYS.indexOf(a) - ISSUE_KEYS.indexOf(b))))
  : tidy(file, files[file]));

/** The names of the fields in JSON are for those who edit by hand. */
const forPeople = (message) => message.replaceAll(/ \("\w+"\)/g, '');

/** The places of everything that must be filled in and is empty. */
function missingIn(file) {
  const found = [];
  const walk = (value, [first, ...rest], place) => {
    if (first === undefined) { if (Array.isArray(value) ? !value.length : !(value?.hr ?? value)) found.push(place); }
    else if (first === '*') (value ?? []).forEach((item, i) => walk(item, rest, `${place}/${i}`));
    else walk(value?.[first], rest, `${place}/${first}`);
  };
  for (const [pattern, field] of fields) {
    const [root, ...steps] = pattern.split('/');
    if (field.required && root === (isNewsFile(file) ? '*.md' : file)) walk(files[file], steps, file);
  }
  return found;
}

/** [{ file, text, places }]: what has to be put right before the file is made. */
function mistakes(changes) {
  // A text that is only in English: on the Croatian page there would be nothing
  const inCroatian = (place) => { const { owner, key } = locate(place); return owner?.[key]?.en ? ` (${tr('hrvatski')})` : ''; };
  const known = JSON.stringify(published);
  const exists = (path) => uploads.has(path) || known.includes(`"${path}"`);
  const news = changes.filter((file) => isNewsFile(file) && files[file]).flatMap((file) => {
    const found = missingIn(file).map((place) => ({ file, text: `${partName(file)}: ${tr('nedostaje {what}', { what: labelOf(fieldAt(fields, place)).toLowerCase() + inCroatian(place) })}`, places: [place] }));
    checkSections(files[file].sections, `${file}/sections`, (message, place) => found.push({ file, text: `${partName(file)}: ${trMessage(message)}`, places: [place] }), exists);
    const { sections } = files[file];
    if (!sections.some(({ text }) => text?.hr?.trim())) {
      const first = Math.max(sections.findIndex(({ text }) => text?.en?.trim()), sections.findIndex(({ text }) => text));
      const place = first < 0 ? `${file}/sections` : `${file}/sections/${first}/text`;
      if (!found.some(({ places }) => places.includes(place))) found.push({ file, text: `${partName(file)}: ${tr('nedostaje {what}', { what: tr('tekst vijesti') + inCroatian(place) })}`, places: [place] });
    }
    return found;
  });
  const content = Object.fromEntries(Object.entries(files).filter(([file]) => !isNewsFile(file)));
  return [...news, ...checkContent(content, exists)
    .map(({ file, message, place }) => {
      if (place) return { file, text: `${partName(file)}: ${trMessage(forPeople(message))}`, places: [`${file}/${place}`] };
      const key = message.match(/^tekst "([^"]+)" nema/)?.[1];
      return key
        ? { file, text: `${partName(file)}: ${tr('prazan tekst')} (${tr(TEXT_GROUPS.find(({ id }) => id === key.split('.')[0])?.title ?? key)})`, places: [`${file}/${key}`] }
        : { file, text: `${partName(file)}: ${trMessage(forPeople(message))}`, places: missingIn(file) };
    })];
}

const isCroatianText = (place) => !!place && ['both', 'bothLong', 'article'].includes(fieldAt(fields, place)?.type);

async function finish() {
  canvas.close();
  const changes = changedFiles();
  if (!changes.length) { say(tr('Još ništa niste promijenili.')); return; }

  const wrong = mistakes(changes);
  if (wrong.length) {
    openCard({ title: tr('Još nedostaje'), build: () => h('ul', { class: 'mistakes' }, wrong.map(({ file, text, places }) => h('li', {}, h('button', { type: 'button', onclick: () => {
      canvas.close();
      goTo(places[0] ?? file, { lang: isCroatianText(places[0]) ? 'hr' : undefined, open: places.length ? places : undefined });
    } }, text)))) });
    return;
  }

  const added = usedUploads();
  let file;
  if (changes.length === 1 && !added.length && !isNewsFile(changes[0])) {
    file = { name: changes[0], blob: new Blob([prettyJson(ordered(changes[0]))], { type: 'application/json' }) };
  } else {
    file = {
      name: `steam-fanzin-${new Date().toLocaleDateString('sv-SE')}.zip`,
      blob: await createZip([
        ...changes.map((name) => (isNewsFile(name)
          ? { name: `${folderOf(name)}/vijest.md`, data: files[name] ? newsText(name, files[name], timeline()) : REMOVED_NEWS }
          : { name: `sadrzaj/${name}`, data: prettyJson(ordered(name)) })),
        ...added.map(([path, { blob }]) => ({ name: path, data: blob })),
      ]),
    };
  }
  download(file);

  isFinished = true;
  clearTimeout(saveTimer);
  try {
    await finishDraft(DRAFT, { at: Date.now(), ...file, parts: ownChanges().map((name) => [name, (files[name] ?? published[name])?.title ?? null]) });
  } catch (error) {                            // no room in the browser: without the history the changes must stay
    console.error(error);
    isFinished = false;
    say(tr('Preuzeto. Izmjene su ostale i ovdje jer ih preglednik nije mogao spremiti u povijest.'));
    return;
  }
  await leave(tr('U mapi „Preuzimanja” je datoteka {name}. Pošaljite je osobi koja održava stranicu: izmjene će se vidjeti kad ih objavi.', { name: file.name }));
}

/** From the editor to the same page of the website, where `message` is shown. */
async function leave(message) {
  try { sessionStorage.setItem(MESSAGE, message); } catch { /* storage blocked */ }
  const { page, news, lang } = preview;
  const name = page === 'article.html' && !published[news] ? 'news.html' : page;
  const address = new URL(`../${name === 'index.html' ? '' : name}`, location.href);       // the home page is only steamfanzin.com
  if (page === 'article.html' && published[news]) address.searchParams.set('id', idOf(news));
  if (lang !== getLanguage()) address.searchParams.set('lang', lang);
  await wait(500);                             // some browsers stop a download if the page is left at once
  location.replace(address);                   // not back to the changes with the button Back
}


// ---------- The files that were made here ---------------------------------------------------

function openHistory() {
  openCard({
    title: tr('Povijest izmjena'), wide: true,
    build: () => [h('p', { class: 'hint' }, tr('Ovo ste završili u ovom pregledniku. Ako ste izgubili datoteku, preuzmite je ponovno.')),
      h('div', { class: 'changes' }, finished.map((entry) => h('section', { class: 'past' },
        h('p', {}, h('strong', {}, new Date(entry.at).toLocaleString(locale(), { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' })),
          h('small', {}, entry.parts.map(([file, title]) => partName(file, title)).join(', '))),
        h('button', { type: 'button', class: 'btn btn--small', onclick: () => download(entry) }, tr('Preuzmi')),
        h('button', { type: 'button', class: 'past__remove', title: tr('Ukloni'), 'aria-label': tr('Ukloni'), onclick: () => safely(() => forget(entry)) }, sign('close')))))],
  });
}

async function forget(entry) {
  entry.blob = new Blob([await entry.blob.arrayBuffer()], { type: entry.blob.type });      // into memory, so it can be put back
  await removeFinished(entry);
  finished = finished.filter((other) => other !== entry);
  if (finished.length) canvas.redraw(); else openMenu();
  say(tr('Uklonjeno.'), [tr('Vrati'), () => safely(async () => {
    await saveFinished(entry);
    finished = [...finished, entry].sort((a, b) => b.at - a.at);
    openHistory();
  })]);
}


// ---------- Loading changes from another computer ------------------------------------------

async function isSameFile(a, b) {
  if (a.size !== b.size) return false;
  const [first, second] = (await Promise.all([a.arrayBuffer(), b.arrayBuffer()])).map((buffer) => new Uint8Array(buffer));
  return first.every((byte, i) => byte === second[i]);
}

/** The same content with a picture or a document under another name; in the text of a news there is only its file name. */
function withPath(content, from, to) {
  const [name, newName] = [from, to].map((path) => path.split('/').pop());
  return JSON.parse(JSON.stringify(content), (key, value) => (value === from ? to : typeof value === 'string' && from.startsWith('vijesti/') ? value.replaceAll(`](${name})`, `](${newName})`) : value));
}

/** What is in the file goes over the same things here; everything else that was changed here stays. */
async function load(list) {
  const found = new Map();
  const texts = [];
  const media = [];
  for (const file of list) {
    const isZip = /\.zip$/i.test(file.name);
    for (const { name, blob } of isZip ? await readZip(file) : [{ name: file.name, blob: file }]) {
      const json = name.split('/').pop().replace(/ ?\(\d+\)(?=\.json$)/, '');   // "partneri (1).json"
      const news = inNewsFolder(name);
      if (isZip && name.includes(`${UPLOADS_FOLDER}/`)) media.push([name.slice(name.indexOf(`${UPLOADS_FOLDER}/`)), blob]);
      else if (news?.isText) texts.push([news.id, await blob.text()]);
      else if (news) media.push([`vijesti/${news.id}/${news.name}`, blob]);
      else if (isContentFile(json)) found.set(json, JSON.parse(await blob.text()));
    }
  }
  const set = Object.fromEntries(found);
  namesToNumbers(set);
  peopleToPartners(set, files[CONTENT_FILES.partners]);
  for (const [file, content] of Object.entries(set)) { const now = converted(file, content); if (now) found.set(file, now); else found.delete(file); }
  const removedNews = texts.filter(([, text]) => isRemovedNews(text)).map(([id]) => `${id}.md`);
  for (const [id, text] of texts) if (!removedNews.includes(`${id}.md`)) found.set(`${id}.md`, readNews(id, text, [...timeline(), ...(found.get(CONTENT_FILES.timeline) ?? [])]));
  if (!found.size && !removedNews.length) throw new Error(tr('U toj datoteci nema izmjena. Odaberite onu koju ste preuzeli iz Editora.'));

  for (const [path, blob] of media) {
    if (!uploads.has(path)) { addUpload(path, blob); continue; }
    if (await isSameFile(uploads.get(path).blob, blob)) continue;
    // Another picture with the same name was already added here: the new one gets a name of its own
    const free = freePath(path.slice(0, path.lastIndexOf('/')), fileName(path), media.map(([other]) => other));
    addUpload(free, blob);
    for (const [file, content] of found) found.set(file, withPath(content, path, free));
  }
  for (const [file, content] of found) {
    const mine = files[file];
    files[file] = copy(mine && isChanged(file) ? merge(published[file], content, mine).value : content);
    delete bases[file];
  }
  for (const file of removedNews) { delete files[file]; delete bases[file]; }
  adoptCategories(files);
  const [first = removedNews[0]] = found.keys();
  canvas.close();
  changed({ now: true });
  const { page, target, news } = whereIs(`${first}/`);
  show(page, target, news);
  say(tr('Učitano.'), [tr('Vrati'), undo]);
}

const picker = $('[data-load-input]');
picker.addEventListener('change', async () => {
  await safely(() => load([...picker.files]));
  picker.value = '';
});


// ---------- Events --------------------------------------------------------------------------

/** Ctrl+S only says that everything is already kept; Ctrl+Z / Ctrl+Y when nothing is being typed (there the browser has its own). */
function shortcut(event, isTyping = !!event.target.closest?.('input, textarea, [contenteditable]')) {
  if (!event.ctrlKey && !event.metaKey) return;
  const key = event.key.toLowerCase();
  if (key === 's') { event.preventDefault(); safely(async () => { await save(); say(tr('Spremljeno u ovom pregledniku.')); }); }
  if (isTyping) return;
  if (key === 'z') { event.preventDefault(); if (event.shiftKey) redo(); else undo(); }
  if (key === 'y') { event.preventDefault(); redo(); }
}
document.addEventListener('keydown', (event) => shortcut(event));

const layoutPreview = () => { fitPreview($('[data-stage]'), frame, preview.device); };
new ResizeObserver(layoutPreview).observe($('[data-stage]'));


// ---------- Start ---------------------------------------------------------------------------

/** The time in the address: the server of the website may keep an old copy for a while after something was published. */
const getJson = async (name) => {
  const response = await fetch(`../data/${name}.json?${Date.now()}`, { cache: 'no-store' });
  if (!response.ok) throw new Error(`data/${name}.json: ${response.status}`);
  return response.json();
};

/** What is on the site now: { file: content }. */
async function loadPublished() {
  const [content, news] = await Promise.all([getJson('content'), getJson('news')]);
  const result = { ...content.files, ...Object.fromEntries(news.map((item) => [`${item.id}.md`, fromSite(item)])) };
  for (const file of [CONTENT_FILES.issues, CONTENT_FILES.timeline]) result[file] = result[file].map((item, i) => ({ id: `${i + 1}`, ...item }));
  adoptCategories(result, result);
  for (const { documents } of news) for (const { url, size } of documents ?? []) sizes.set(url, size);
  return result;
}

try {
  published = await loadPublished();
  files = copy(published);
  await restore().catch(console.error);        // a draft that cannot be read must not stop the editor
  finished = await loadHistory();
  present = JSON.stringify(files);
  button.hidden = false;
  createButton(button, { click: () => { if (canvas.isOpen(button)) canvas.close(); else openMenu(); }, moved: () => canvas.place() });
  changed();
  drawMenu();
  const last = { ...preview, ...lastPage() };
  Object.assign(preview, { page: null });
  useLanguage(last.lang ?? 'hr');
  show(last.page, null, last.news);
  preview.version = last.version ?? null;
  layoutPreview();
} catch (error) {
  console.error(error);
  window.editorFailed();
}
