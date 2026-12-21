// Builds the website into _site/ (this is what GitHub Pages publishes).
//
//   node scripts/build.mjs
//
// 1. reads and checks sadrzaj/ (texts, settings, the journal…) and vijesti/ (news)
// 2. copies src/, the news photos and the files from sadrzaj/datoteke/ → _site/
// 3. writes _site/data/*.json and the colours in theme.css
// 4. writes the header, footer and every section into the pages (see render.mjs)

import { cp, rm, mkdir, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { UPLOADS_FOLDER } from '../src/assets/js/lib/content.js';
import { ROOT, collectContent, themeCss } from './content.mjs';
import { NEWS_DIR, blocking, collectNews, reportProblems } from './news.mjs';
import { PAGES, renderPage } from './render.mjs';

const OUT = path.join(ROOT, '_site');

const [{ news, site, problems, removed }, { files }] = await Promise.all([collectNews(), collectContent()]);
const stopping = blocking(problems);
reportProblems(stopping.length ? stopping : problems);

// The published site stays as it is until the mistake is fixed
if (stopping.length) {
  console.log('\nObjava je zaustavljena: ispravite datoteke u mapi sadrzaj/.');
  process.exit(1);
}

await rm(OUT, { recursive: true, force: true });
await cp(path.join(ROOT, 'src'), OUT, { recursive: true });

const copyFolder = async (from, to, skip = () => false) => {
  await mkdir(path.join(OUT, to), { recursive: true });
  if (existsSync(from)) await cp(from, path.join(OUT, to), { recursive: true, filter: (source) => source === from || !skip(path.basename(source)) });
};
await copyFolder(NEWS_DIR, 'vijesti', (name) => name.startsWith('_') || removed.includes(name) || name.toLowerCase() === 'readme.md');
await copyFolder(path.join(ROOT, UPLOADS_FOLDER), UPLOADS_FOLDER, (name) => name.startsWith('.'));

await mkdir(path.join(OUT, 'data'), { recursive: true });
// `content` is for the editor: the files as they are in sadrzaj/
for (const [name, data] of Object.entries({ ...site, news, content: { files } })) {
  await writeFile(path.join(OUT, 'data', `${name}.json`), JSON.stringify(data, null, 1));
}
await writeFile(path.join(OUT, 'assets', 'css', 'theme.css'), await themeCss(site.settings));
for (const page of PAGES) await writeFile(path.join(OUT, page), await renderPage(page, { news, site }));
await writeFile(path.join(OUT, '.nojekyll'), '');

const errors = problems.filter((p) => p.level === 'error').length;
console.log(`\nGotovo: ${news.length} vijesti objavljeno${errors ? `, ${errors} s greškom preskočeno` : ''} → _site/`);
