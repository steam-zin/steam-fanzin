// Reads the content of the website from sadrzaj/*.json (see src/assets/js/lib/content.js).
// Shared by build.mjs, dev.mjs, news.mjs and render.mjs. Files that start with _ are skipped.
//
// Run directly (node scripts/content.mjs) it prints { files, site, problems } as JSON.

import { readdir, readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { CONTENT_FILES, CONTENT_FOLDER, checkContent, isContentFile, siteData } from '../src/assets/js/lib/content.js';

export const ROOT = path.resolve(import.meta.dirname, '..');
export const CONTENT_DIR = path.join(ROOT, CONTENT_FOLDER);
const SRC = path.join(ROOT, 'src');

/** "assets/…" is in src/, "sadrzaj/datoteke/…" next to it. */
const onDisk = (url) => path.join(url.startsWith(`${CONTENT_FOLDER}/`) ? ROOT : SRC, url);

/**
 * files: { name: content } as written; site: the same, ready for the pages.
 * A problem here stops the publishing (see build.mjs).
 */
export async function collectContent() {
  const files = {};
  const problems = [];
  const report = (file, message) => problems.push({ level: 'error', path: `${CONTENT_FOLDER}/${file}`, message });

  for (const file of (await readdir(CONTENT_DIR)).filter((name) => name.endsWith('.json') && !/^[_.]/.test(name)).sort()) {
    if (!isContentFile(file)) {
      const name = file.replace(/ ?\(\d+\)(?=\.json$)/, '');      // "partneri (1).json": downloaded twice
      report(file, isContentFile(name) ? `preimenujte datoteku u ${name} (tako zamijeni postojeću).` : `nepoznato ime datoteke. Može biti: ${Object.values(CONTENT_FILES).join(', ')}.`);
      continue;
    }
    try {
      files[file] = JSON.parse(await readFile(path.join(CONTENT_DIR, file), 'utf8'));
    } catch (error) {
      report(file, `datoteka nije ispravan JSON (najčešće zarez viška ili zarez koji nedostaje): ${error.message}`);
    }
  }
  if (!problems.length) for (const { file, message } of checkContent(files, (url) => existsSync(onDisk(url)))) report(file, message);

  return { files, site: siteData(files), problems };
}

/** theme.css with the colours from sadrzaj/postavke.json. */
export async function themeCss({ colors }) {
  const css = await readFile(path.join(SRC, 'assets', 'css', 'theme.css'), 'utf8');
  const names = { theme: '--theme', themeDark: '--theme-dark' };
  return Object.entries(names).reduce((text, [id, name]) => text.replace(new RegExp(`(\\n\\s*${name}:\\s*)[^;]+;`), `$1${colors[id]};`), css);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.stdout.write(JSON.stringify(await collectContent()));
}
