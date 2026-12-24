// The issues of the journal (sadrzaj/casopis.json), from the first one, and the partners of the project;
// everything that can be computed from them is here. An issue and its timeline (phases.js) don't depend on each other,
// but both have a number and a school year: { number: 3, schoolYear: '2026./2027.' }

export const STEAM = ['S', 'T', 'E', 'A', 'M'];
export const PICTURE_KINDS = ['illustration', 'photo'];

/** The lists in the files start with the oldest one, and the pages with the newest. */
export const newestFirst = (list) => [...list].reverse();

/** The same person in more issues or school years: without titles ("prof. dr. sc.", ", dipl. ing.") and extra spaces. */
export const personKey = (name) => String(name ?? '').split(',')[0].split(/\s+/).filter((word) => word && !word.endsWith('.')).join(' ').toLowerCase();

/** The pictures that can be shown: somebody can also be named without one. */
export const picturesOf = (issue) => (issue.pictures ?? []).filter(({ image }) => image);

/** "2026./2027." */
export const SCHOOL_YEAR = /^\d{4}\.\/\d{4}\.$/;
export const FIRST_SCHOOL_YEAR = '2024./2025.';       // of the journal
const startOf = (schoolYear) => (SCHOOL_YEAR.test(schoolYear ?? '') ? Number(schoolYear.slice(0, 4)) : NaN);

/** The word before the number. Not in tekstovi.json: the Croatian name is also a part of the address of a phase (phases.js). */
export const ISSUE = { hr: 'Broj', en: 'Issue' };
/** { hr: 'Broj 3', en: 'Issue 3' }; null: it has no number yet. */
export const issueTitle = ({ number }) => (number ? { hr: `${ISSUE.hr} ${number}`, en: `${ISSUE.en} ${number}` } : null);

/** "03/03", as on the cover: the number of the issue / which school year of the journal it is. In the editor "––" for what isn't known yet. */
export const coverMark = ({ number, schoolYear }) => [number, startOf(schoolYear) - startOf(FIRST_SCHOOL_YEAR) + 1]
  .map((part) => (part ? String(part).padStart(2, '0') : '––')).join('/');

/**
 * All the numbers of the issues for "Brojke": { <id>: { id, values, total } }; values has one number per issue
 * (null = not entered).
 */
export function numbersOf(issues) {
  const row = (id, value) => {
    const values = issues.map((issue) => value(issue) || null);
    return { id, values, total: values.reduce((sum, number) => sum + (number ?? 0), 0) };
  };
  return {
    papers: row('papers', (issue) => issue.articles.length),
    gallery: row('gallery', (issue) => picturesOf(issue).length),
    pages: row('pages', (issue) => issue.pages),
    copies: row('copies', (issue) => issue.copies),
  };
}

// ---------- Partners (sadrzaj/partneri.json) -----------------------------------------------
// A partner is a partner of the project in some school years, with the journal or without it:
//   { id, name, logo, wide, years: [{ schoolYear: '2025./2026.', people: ['prof. dr. sc. …'] }] }

const yearsOf = (partner) => (partner.years ?? []).map(({ schoolYear }) => schoolYear);

/** The school years in which the project had partners, the newest first. */
export const partnerYears = (partners) => [...new Set(partners.flatMap(yearsOf))].sort().reverse();

/** "Partneri" in "Brojke": everyone who was a partner in any school year, counted once. */
export const partnerCount = (partners) => partners.filter((partner) => yearsOf(partner).length).length;

/** "prof. dr. sc. Ana Horvat" → "horvat ana": people are put in order by their surname. */
const surnameFirst = (name) => { const words = personKey(name).split(' '); return [words.at(-1), ...words.slice(0, -1)].join(' '); };

/**
 * The partners of one school year, or all of them (`schoolYear` null), each with its people of every year:
 * { …partner, since, people: [{ name, years }] }. Who was there in more years comes first, the others by surname;
 * the same person is there once, as written the last time.
 */
export function partnersIn(partners, schoolYear) {
  return partners.filter((partner) => schoolYear === null || yearsOf(partner).includes(schoolYear)).map((partner) => {
    const years = [...(partner.years ?? [])].sort((a, b) => a.schoolYear.localeCompare(b.schoolYear));
    const people = new Map();
    for (const { schoolYear: year, people: names = [] } of years) {
      for (const name of names) people.set(personKey(name), { name, years: [...(people.get(personKey(name))?.years ?? []), year] });
    }
    const order = (a, b) => b.years.length - a.years.length || surnameFirst(a.name).localeCompare(surnameFirst(b.name), 'hr');
    return { ...partner, since: years[0]?.schoolYear, people: [...people.values()].sort(order) };
  });
}

/** Mistakes in the issues, in plain words for the person who edits them. `say(message, place)`: place = where in the file. */
export function checkIssues(issues, { fileExists, say }) {
  issues.forEach((issue, i) => {
    const name = issueTitle(issue)?.hr;
    const where = name ? `broj "${name}"` : `${i + 1}. broj`;
    const missing = (what, key) => say(`${where}: nedostaje ${what}.`, `${i}/${key}`);
    if (!name) missing('broj časopisa', 'number');
    if (!issue.schoolYear) missing('školska godina', 'schoolYear');
    else if (!SCHOOL_YEAR.test(issue.schoolYear)) say(`${where}: školska godina "${issue.schoolYear}" mora biti u obliku 2025./2026.`, `${i}/schoolYear`);
    if (!issue.cover) missing('naslovnica', 'cover');
    else if (!fileExists(issue.cover)) say(`${where}: datoteka ${issue.cover} ne postoji.`, `${i}/cover`);
    if (!issue.link) missing('poveznica za čitanje', 'link');
    else if (!/^https?:\/\/\S+$/.test(issue.link)) say(`${where}: poveznica za čitanje ("link") mora počinjati s https://`, `${i}/link`);
    for (const [key, what] of [['number', 'broj časopisa'], ['pages', 'broj stranica'], ['copies', 'naklada']]) if (issue[key] != null && issue[key] !== '' && !(Number.isInteger(issue[key]) && issue[key] > 0)) say(`${where}: ${what} ("${key}") mora biti broj bez navodnika, npr. 120.`, `${i}/${key}`);
    for (const key of ['articles', 'pictures']) if (issue[key] != null && !Array.isArray(issue[key])) { say(`${where}: "${key}" mora biti popis u uglatim zagradama [ ].`); return; }

    (issue.articles ?? []).forEach((article, n) => {
      const at = `${where}, ${article.title ? `rad "${article.title}"` : `${n + 1}. rad`}`;
      if (!article.title) say(`${at}: nedostaje naslov.`, `${i}/articles/${n}/title`);
      if (!article.author) say(`${at}: nedostaje ime autora.`, `${i}/articles/${n}/author`);
      if (!STEAM.includes(article.field)) say(`${at}: područje ("field") mora biti ${STEAM.join(', ')}.`, `${i}/articles/${n}/field`);
    });
    (issue.pictures ?? []).forEach((picture, n) => {
      const at = `${where}, ${n + 1}. slika`;
      if (!picture.author) say(`${at}: nedostaje ime autora.`, `${i}/pictures/${n}/author`);
      if (!PICTURE_KINDS.includes(picture.kind)) say(`${at}: vrsta ("kind") mora biti ${PICTURE_KINDS.join(' ili ')}.`, `${i}/pictures/${n}/kind`);
      if (picture.image && !fileExists(picture.image)) say(`${at}: datoteka ${picture.image} ne postoji.`, `${i}/pictures/${n}/image`);
    });
  });
}

/** Mistakes in the quotes (sadrzaj/citati.json). */
export function checkQuotes(quotes, say) {
  quotes.forEach((quote, i) => {
    if (!quote.text?.hr) say(`${i + 1}. citat: nedostaje tekst.`, `${i}/text`);
    if (!quote.author) say(`${i + 1}. citat: nedostaje ime autora.`, `${i}/author`);
  });
}
