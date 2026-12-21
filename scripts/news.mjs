// Reads every news folder from vijesti/ and turns it into data/news.json.
// Shared by build.mjs (GitHub Actions) and dev.mjs (local preview).
//
//   vijesti/<datum>-<oznaka>/vijest.md   + photos in the same folder
//
// Run directly (node scripts/news.mjs) it prints { news, site, problems } as JSON;
// dev.mjs uses that so code changes never need a server restart.

import { readdir, readFile, stat } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { isCategory, isRemovedNews, newsFromFile, NEWS_FILE, withCategories } from '../src/assets/js/lib/news-file.js';
import { allPhases, matchPhase, phaseName } from '../src/assets/js/lib/phases.js';
import { ROOT, collectContent } from './content.mjs';
import { checkSections } from '../src/assets/js/lib/content.js';

export { ROOT };

export const NEWS_DIR = path.join(ROOT, 'vijesti');

/**
 * Returns { news, site, problems, removed }; `site` is the content from sadrzaj/, `removed` the folders of the news that were removed in the editor. A broken news item never stops the build: it is
 * skipped and reported, so one typo can't take the whole site down.
 */
export async function collectNews() {
  const news = [];
  const removed = [];
  const { site, problems } = await collectContent();      // mistakes in sadrzaj/ are reported here too
  if (!existsSync(NEWS_DIR)) return { news, site, problems, removed };

  const entries = await readdir(NEWS_DIR, { withFileTypes: true });

  for (const entry of entries) {
    if (entry.isFile() && entry.name.endsWith('.md') && entry.name.toLowerCase() !== 'readme.md') {
      problems.push({ level: 'error', file: entry.name, message: 'Vijest mora biti u svojoj mapi (vijesti/<id>/vijest.md). Preuzmite je ponovno iz editora.' });
    }
    if (!entry.isDirectory() || entry.name.startsWith('_') || entry.name.startsWith('.')) continue;

    const folder = entry.name;
    const dir = path.join(NEWS_DIR, folder);
    const mdFiles = (await readdir(dir)).filter((name) => name.toLowerCase().endsWith('.md'));
    const mdName = mdFiles.includes(NEWS_FILE) ? NEWS_FILE : mdFiles[0];
    const file = `${folder}/${mdName ?? NEWS_FILE}`;
    if (!mdName) {
      problems.push({ level: 'error', file, message: `U mapi nema datoteke ${NEWS_FILE}. Vijest nije objavljena.` });
      continue;
    }

    const text = await readFile(path.join(dir, mdName), 'utf8');
    if (isRemovedNews(text)) { removed.push(folder); continue; }
    if (!/^\d{4}-\d{2}-\d{2}-[a-z0-9]+$/.test(folder)) {
      problems.push({ level: 'warning', file, message: 'Ime mape trebalo bi biti u obliku 2026-11-04-k3f9q2xa (datum i oznaka). Ime mape je adresa vijesti.' });
    }
    const { item, errors, warnings } = newsFromFile(folder, text);
    for (const message of errors) problems.push({ level: 'error', file, message: `${message} Vijest nije objavljena.` });
    for (const message of warnings) problems.push({ level: 'warning', file, message });
    if (!item) continue;
    item.file = file;
    const known = Array.isArray(site.categories) ? site.categories : [];
    for (const { hr } of item.categories) if (!known.some(isCategory(hr))) problems.push({ level: 'warning', file, message: `Kategorija "${hr}" nije u datoteci sadrzaj/kategorije.json, pa nema odabranu boju ni engleski naziv.` });
    item.categories = withCategories(item.categories, known);

    const exists = (picture) => !picture.startsWith('vijesti/') || existsSync(path.join(ROOT, picture));
    for (const picture of [item.image, ...item.gallery].filter((name) => name && !exists(name))) problems.push({ level: 'warning', file, message: `Fotografija "${path.basename(picture)}" ne postoji u mapi vijesti.` });
    checkSections(item.sections, 'odjeljci', (message) => problems.push({ level: 'warning', file, message: `${message[0].toUpperCase()}${message.slice(1)}` }), exists);
    for (const doc of item.documents) {
      const docPath = path.join(ROOT, doc.url);
      if (!existsSync(docPath)) {
        problems.push({ level: 'warning', file, message: `Dokument "${doc.file}" ne postoji u mapi vijesti.` });
        continue;
      }
      doc.size = (await stat(docPath)).size;   // shown next to the download link
    }

    if (item.phase) {
      const found = matchPhase(site.timeline, item.phase);
      if (!found) problems.push({ level: 'warning', file, message: `Faza "${item.phase}" ne postoji u datoteci sadrzaj/tijek.json. Moguće: ${allPhases(site.timeline).map(({ entry, phase }) => `"${phaseName(entry, phase)}"`).join(', ') || 'nijedna'}.` });
      item.phase = found?.id ?? '';
    }

    news.push(item);
  }

  news.sort((a, b) => b.date.localeCompare(a.date) || a.id.localeCompare(b.id));
  return { news, site, problems, removed };
}

/** A mistake in sadrzaj/ stops the publishing; a broken news item is only skipped. */
export const blocking = (problems) => problems.filter((problem) => problem.level === 'error' && problem.path);

/** Print problems; on GitHub Actions they also appear as annotations on the run. */
export function reportProblems(problems) {
  const onGitHub = process.env.GITHUB_ACTIONS === 'true';
  for (const { level, file, path: source = `vijesti/${file}`, message } of problems) {
    if (onGitHub) console.log(`::${level} file=${source},title=${file ?? source}::${message}`);
    else console.log(`${level === 'error' ? '✗' : '!'} ${source}: ${message}`);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.stdout.write(JSON.stringify(await collectNews()));
}
