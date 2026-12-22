// The content of the website: the JSON files in sadrzaj/, one per part of the site.
// Everything that can be edited is there, and the editor (/editor/) writes the same files.
// Used by the build (scripts/content.mjs), the editor and its preview.

import { SCHOOL_YEAR, checkIssues, checkQuotes } from './journal.js';
import { categoryId } from './news-file.js';
import { checkTimeline } from './phases.js';

export const CONTENT_FOLDER = 'sadrzaj';
export const UPLOADS_FOLDER = `${CONTENT_FOLDER}/datoteke`;   // pictures added in the editor

/** name used in the code → file */
export const CONTENT_FILES = {
  settings: 'postavke.json',
  texts: 'tekstovi.json',
  issues: 'casopis.json',
  timeline: 'tijek.json',
  quotes: 'citati.json',
  brief: 'ukratko.json',
  goals: 'ciljevi.json',
  about: 'o-projektu.json',
  partners: 'partneri.json',
  categories: 'kategorije.json',
};

export const isContentFile = (file) => Object.values(CONTENT_FILES).includes(file);

/** { file name: content } → what the pages work with: { issues, timeline, goals… } */
export function siteData(files) {
  const site = Object.fromEntries(Object.entries(CONTENT_FILES).map(([name, file]) => [name, files[file]]));
  const list = (value, missing) => (Array.isArray(value) ? value : []).map((item, i) => ({ id: `${i + 1}`, ...missing, ...item }));
  site.issues = list(site.issues, { articles: [] });
  site.timeline = list(site.timeline, { phases: [] });
  site.quotes ??= [];
  return site;
}

/** Anything filled in by hand: an empty card or section is skipped, as if it weren't there. */
export const hasContent = (value) => (value !== null && typeof value === 'object'
  ? Object.entries(value).some(([key, inner]) => key !== 'template' && hasContent(inner))
  : String(value ?? '').trim() !== '');

/** What a section must have: [key, what is missing, key inside every item of a list]. */
const SECTION_NEEDS = {
  'photo-right': [['photo', 'fotografija']],
  'photo-left': [['photo', 'fotografija']],
  photo: [['photo', 'fotografija']],
  text: [['text', 'tekst']],
  cards: [['cards', 'sadržaj kartica']],
  steps: [['steps', 'sadržaj koraka']],
  goals: [['goals', 'sadržaj ciljeva']],
  people: [['people', 'osobe'], ['people', 'ime osobe', 'name']],
  numbers: [['numbers', 'brojke'], ['numbers', 'broj', 'number']],
  gallery: [['photos', 'fotografije']],
  quote: [['quote', 'citat']],
};
const inCroatian = (value) => (value !== null && typeof value === 'object' && 'hr' in value ? value.hr : value);

const COLOR = /^#[0-9a-f]{6}$/i;

/** Mistakes in sections, of "O projektu", of "Ukratko o projektu" or of a news: say(message, place), the place inside `at`. */
export function checkSections(sections, at, say, fileExists = () => true) {
  sections.forEach((section, i) => {
    const place = `${at}/${i}`;
    const where = section.title?.hr ? `odjeljak "${section.title.hr}"` : `${i + 1}. odjeljak`;
    if (!SECTION_NEEDS[section.template]) { say(`${where}: nepoznat izgled "${section.template ?? ''}". Može biti: ${Object.keys(SECTION_NEEDS).join(', ')}.`, place); return; }
    if (!hasContent(section)) return;
    for (const [key, what, inner] of SECTION_NEEDS[section.template]) {
      if (!inner) { if (!hasContent(inCroatian(section[key]))) say(`${where}: nedostaje ${what}.`, `${place}/${key}`); continue; }
      (section[key] ?? []).forEach((item, n) => { if (hasContent(item) && !hasContent(inCroatian(item[inner]))) say(`${where}: nedostaje ${what}.`, `${place}/${key}/${n}/${inner}`); });
    }
    const exists = (path, inner) => { if (path && !fileExists(path)) say(`${where}: datoteka ${path} ne postoji.`, `${place}/${inner}`); };
    exists(section.photo, 'photo');
    (section.photos ?? []).forEach((path, n) => exists(path, `photos/${n}`));
    (section.people ?? []).forEach(({ photo }, n) => exists(photo, `people/${n}/photo`));
  });
}

/** Mistakes in the content, in plain words: [{ file, message, place }] (`place`: where in the file, if known). `fileExists` checks pictures. */
export function checkContent(files, fileExists = () => true) {
  const problems = [];
  const check = (name, test) => {
    const file = CONTENT_FILES[name];
    const say = (message, place) => problems.push({ file, message, place });
    if (!files[file]) say('datoteka nedostaje.');
    else test(files[file], say);
  };
  const exists = (say, where, path, place) => { if (!fileExists(path)) say(`${where}: datoteka ${path} ne postoji.`, place); };
  const picture = (say, where, path) => {
    if (!path) say(`${where}: nedostaje slika.`);
    else exists(say, where, path);
  };
  const list = (value, say) => (Array.isArray(value) ? value : (say('sadržaj mora biti popis u uglatim zagradama [ ].'), []));

  check('settings', ({ colors = {}, contact = {}, social = [] }, say) => {
    for (const [id, name] of [['theme', 'glavna boja'], ['themeDark', 'tamna boja']]) {
      if (!COLOR.test(colors[id] ?? '')) say(`${name} ("${id}") mora biti u obliku #14807a.`);
    }
    for (const email of contact.emails ?? []) if (!/^\S+@\S+\.\S+$/.test(email)) say(`"${email}" nije ispravna e-mail adresa.`);
    for (const { label, href } of social) if (!label || !/^https?:\/\//.test(href ?? '')) say(`društvena mreža "${label || href || '?'}": treba naziv i adresa koja počinje s https://`);
  });
  check('texts', (texts, say) => {
    for (const [key, text] of Object.entries(texts)) if (!text?.hr?.trim()) say(`tekst "${key}" nema hrvatsku verziju.`);
  });
  check('goals', (goals, say) => list(goals, say).forEach((goal, i) => {
    const where = goal.title?.hr ? `cilj "${goal.title.hr}"` : `${i + 1}. cilj`;
    if (!goal.title?.hr) say(`${where}: nedostaje naslov.`);
  }));
  for (const name of ['brief', 'about']) {
    check(name, ({ sections }, say) => {
      if (!Array.isArray(sections)) { say('nedostaje popis "sections": [ ].'); return; }
      checkSections(sections, 'sections', say, fileExists);
    });
  }
  check('partners', (partners, say) => {
    const ids = new Set();
    list(partners, say).forEach((partner, i) => {
      const where = partner.name || partner.id ? `partner "${partner.name || partner.id}"` : `${i + 1}. partner`;
      if (!/^[a-z0-9-]+$/.test(partner.id ?? '')) say(`${where}: kratka oznaka smije imati samo mala slova bez kvačica, brojeve i crticu, npr. "fer".`);
      if (ids.has(partner.id)) say(`${where}: kratka oznaka "${partner.id}" već postoji.`);
      ids.add(partner.id);
      if (!partner.name) say(`${where}: nedostaje naziv.`);
      else if (typeof partner.name !== 'string') say(`${where}: naziv se ne prevodi, upišite samo "name": "…".`);
      picture(say, where, partner.logo);
      if (!Array.isArray(partner.years) || !partner.years.length) { say(`${where}: nedostaje školska godina.`, `${i}/years`); return; }
      const seen = new Set();
      partner.years.forEach(({ schoolYear, people = [] }, n) => {
        if (!SCHOOL_YEAR.test(schoolYear ?? '')) say(`${where}: školska godina "${schoolYear ?? ''}" mora biti u obliku 2025./2026.`, `${i}/years/${n}`);
        else if (seen.has(schoolYear)) say(`${where}: školska godina ${schoolYear} je upisana dvaput.`, `${i}/years/${n}`);
        seen.add(schoolYear);
        if (!Array.isArray(people) || people.some((person) => typeof person !== 'string' || !person.trim())) say(`${where}, ${schoolYear}: treba popis imena u uglatim zagradama [ ].`, `${i}/years/${n}`);
      });
    });
  });

  check('categories', (categories, say) => {
    const seen = new Set();
    list(categories, say).forEach(({ name, color }, i) => {
      const where = name?.hr || name?.en ? `kategorija "${name.hr || name.en}"` : `${i + 1}. kategorija`;
      if (!name?.hr?.trim()) say(`${where}: nedostaje hrvatski naziv.`, `${i}/name`);
      if (!name?.en?.trim()) say(`${where}: nedostaje engleski naziv.`, `${i}/name`);
      if (!COLOR.test(color ?? '')) say(`${where}: boja ("color") mora biti u obliku #14807a.`, String(i));
      if (name?.hr && seen.has(categoryId(name.hr))) say(`${where} već postoji.`, `${i}/name`);
      seen.add(categoryId(name?.hr ?? ''));
    });
  });

  check('issues', (issues, say) => checkIssues(list(issues, say), { fileExists, say }));
  check('timeline', (timeline, say) => checkTimeline(list(timeline, say), say));
  check('quotes', (quotes, say) => checkQuotes(list(quotes, say), say));
  for (const name of ['issues', 'timeline']) {
    const ids = (Array.isArray(files[CONTENT_FILES[name]]) ? files[CONTENT_FILES[name]] : []).map(({ id }) => id).filter(Boolean);
    for (const id of new Set(ids.filter((id, i) => ids.indexOf(id) !== i))) problems.push({ file: CONTENT_FILES[name], message: `oznaka "${id}" ("id") upisana je dvaput; promijenite jednu.` });
  }
  return problems;
}

/** JSON that is easy to read and edit by hand: short objects and lists stay in one line. */
export function prettyJson(value) {
  const print = (item, indent) => {
    if (item === null || typeof item !== 'object') return JSON.stringify(item);
    const isList = Array.isArray(item);
    const entries = isList ? item.map((part) => ['', part]) : Object.entries(item).filter(([, part]) => part !== undefined);
    if (!entries.length) return isList ? '[]' : '{}';
    const flat = entries.every(([, part]) => part === null || typeof part !== 'object')
      || entries.every(([, part]) => part === null || typeof part !== 'object' || Object.values(part).every((leaf) => typeof leaf !== 'object'));
    const name = (key) => (isList ? '' : `${JSON.stringify(key)}: `);
    const line = entries.map(([key, part]) => name(key) + print(part, '')).join(', ');
    if (indent && flat && line.length <= 130 && !line.includes('\n')) return isList ? `[${line}]` : `{ ${line} }`;
    const inner = `${indent}  `;
    const lines = entries.map(([key, part]) => inner + name(key) + print(part, inner)).join(',\n');
    return isList ? `[\n${lines}\n${indent}]` : `{\n${lines}\n${indent}}`;
  };
  // `indent` is empty only for the whole file, which is never written in one line
  return `${print(value, '')}\n`;
}
