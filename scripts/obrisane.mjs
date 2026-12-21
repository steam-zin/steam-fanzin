// Deletes what was removed in the editor and is still in the repository:
//   - the folders of removed news (see lib/news-file.js)
//   - pictures in sadrzaj/datoteke/ that the content used before and doesn't use any more
// GitHub Actions runs it before every build (.github/workflows/objava.yml) and saves the change.
//
//   node scripts/obrisane.mjs

import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { readdir, rm } from 'node:fs/promises';
import path from 'node:path';
import { UPLOADS_FOLDER } from '../src/assets/js/lib/content.js';
import { collectContent } from './content.mjs';
import { NEWS_DIR, ROOT, collectNews } from './news.mjs';

for (const folder of (await collectNews()).removed) {
  await rm(path.join(NEWS_DIR, folder), { recursive: true });
  console.log(`Obrisana vijest: ${folder}`);
}

/** Was this picture ever in the content? One that wasn't may have been uploaded before the file that uses it. */
function wasUsed(url) {
  try {
    return execFileSync('git', ['log', '-1', '--format=%h', `-S${url}`, '--', ':(glob)sadrzaj/*.json'], { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim() !== '';
  } catch { return false; }          // not a git repository: nothing is deleted
}

const { files, problems } = await collectContent();
const folder = path.join(ROOT, UPLOADS_FOLDER);
if (!problems.length && existsSync(folder)) {          // with a mistake in the content it isn't known what is used
  const content = JSON.stringify(files).normalize();
  for (const name of await readdir(folder)) {
    const url = `${UPLOADS_FOLDER}/${name}`;
    if (name.startsWith('.') || content.includes(JSON.stringify(url.normalize())) || !wasUsed(url)) continue;
    await rm(path.join(folder, name));
    console.log(`Obrisana slika: ${name}`);
  }
}
