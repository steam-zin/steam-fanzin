// The issues of the journal (sadrzaj/casopis.json), from the first one; everything that can be
// computed from them is here. An issue and its timeline (phases.js) don't depend on each other.

export const STEAM = ['S', 'T', 'E', 'A', 'M'];
export const PICTURE_KINDS = ['illustration', 'photo'];

/** The lists in the files start with the oldest one, and the pages with the newest. */
export const newestFirst = (list) => [...list].reverse();

/** The same person in more issues: without titles ("prof. dr. sc.", ", dipl. ing.") and extra spaces. */
export const personKey = (name) => String(name ?? '').split(',')[0].split(/\s+/).filter((word) => word && !word.endsWith('.')).join(' ').toLowerCase();

/** The pictures that can be shown: somebody can also be named without one. */
export const picturesOf = (issue) => (issue.pictures ?? []).filter(({ image }) => image);

/**
 * All the numbers for "Brojke": { <id>: { id, values, total } }; values has one number per issue
 * (null = not entered). A faculty that comes back is counted once.
 */
export function numbersOf(issues) {
  const row = (id, value) => {
    const values = issues.map((issue) => value(issue) || null);
    return { id, values, total: values.reduce((sum, number) => sum + (number ?? 0), 0) };
  };
  const partnerIds = (issue) => Object.keys(issue.partners ?? {});
  return {
    papers: row('papers', (issue) => issue.articles.length),
    gallery: row('gallery', (issue) => picturesOf(issue).length),
    pages: row('pages', (issue) => issue.pages),
    copies: row('copies', (issue) => issue.copies),
    partners: { ...row('partners', (issue) => partnerIds(issue).length), total: new Set(issues.flatMap(partnerIds)).size },
  };
}

/** Partners with their people: { …partner, since, people: [{ name, issues }] }; the newest title of a person wins. */
export function partnersOf(partners, issues) {
  return partners.map((partner) => {
    const people = new Map();
    const add = (name, issue) => {
      const key = personKey(name);
      if (!people.has(key)) people.set(key, { name, issues: [] });
      if (issue) people.get(key).issues.unshift(issue);
    };
    for (const name of partner.people ?? []) add(name);                // not in any issue yet
    const own = issues.filter((issue) => partner.id in (issue.partners ?? {}));
    for (const issue of newestFirst(own)) for (const name of issue.partners[partner.id]) add(name, issue);
    const first = ({ issues: list }) => issues.indexOf(list[0]);
    return { ...partner, since: own[0]?.schoolYear, people: [...people.values()].sort((a, b) => b.issues.length - a.issues.length || first(a) - first(b)) };
  });
}

/** Mistakes in the issues, in plain words for the person who edits them. `say(message, place)`: place = where in the file. */
export function checkIssues(issues, { partnerIds, fileExists, say }) {
  issues.forEach((issue, i) => {
    const name = issue.title?.hr?.trim();
    const where = name ? `broj "${name}"` : `${i + 1}. broj`;
    const missing = (what, key) => say(`${where}: nedostaje ${what}.`, `${i}/${key}`);
    if (!name) missing('naziv', 'title');
    if (!issue.cover) missing('naslovnica', 'cover');
    else if (!fileExists(issue.cover)) say(`${where}: datoteka ${issue.cover} ne postoji.`, `${i}/cover`);
    if (!issue.link) missing('poveznica za čitanje', 'link');
    else if (!/^https?:\/\/\S+$/.test(issue.link)) say(`${where}: poveznica za čitanje ("link") mora počinjati s https://`, `${i}/link`);
    for (const [key, what] of [['pages', 'broj stranica'], ['copies', 'naklada']]) if (issue[key] != null && !(Number.isInteger(issue[key]) && issue[key] > 0)) say(`${where}: ${what} ("${key}") mora biti broj bez navodnika, npr. 120.`, `${i}/${key}`);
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
    for (const [id, people] of Object.entries(issue.partners ?? {})) {
      if (!partnerIds.includes(id)) say(`${where}: partner "${id}" ne postoji u datoteci partneri.json.`);
      if (!Array.isArray(people) || people.some((person) => typeof person !== 'string' || !person.trim())) say(`${where}, partner "${id}": treba popis imena u uglatim zagradama [ ].`);
    }
  });
}

/** Mistakes in the quotes (sadrzaj/citati.json). */
export function checkQuotes(quotes, say) {
  quotes.forEach((quote, i) => {
    if (!quote.text?.hr) say(`${i + 1}. citat: nedostaje tekst.`, `${i}/text`);
    if (!quote.author) say(`${i + 1}. citat: nedostaje ime autora.`, `${i}/author`);
  });
}
