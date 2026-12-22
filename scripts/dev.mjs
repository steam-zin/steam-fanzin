// Local preview with live content:
//
//   node scripts/dev.mjs          → http://localhost:8000
//
// Serves src/ directly, and vijesti/ and sadrzaj/datoteke/ next to it. The pages, the
// colours and /data/*.json are made on every request, the same as in the build, so a saved
// file shows up after a page refresh.

import http from 'node:http';
import { watch } from 'node:fs';
import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { execFile, fork } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { UPLOADS_FOLDER } from '../src/assets/js/lib/content.js';
import { ROOT, themeCss } from './content.mjs';
import { NEWS_DIR, blocking, reportProblems } from './news.mjs';
import { PAGES } from './render.mjs';

// Content is read in a fresh process on every request, so changes to the content
// *and* to the code are visible after a page refresh (no server restart).
const run = promisify(execFile);
async function script(name, ...args) {
  const { stdout } = await run(process.execPath, [path.join(ROOT, 'scripts', name), ...args], { maxBuffer: 50 * 1024 * 1024 });
  return stdout;
}

async function collect() {
  const { news, site, problems } = JSON.parse(await script('news.mjs'));
  reportProblems(problems);
  return { news, site, problems };
}

/** /data/<name>.json */
async function data(name) {
  if (name === 'content') return { files: JSON.parse(await script('content.mjs')).files };
  const { news, site } = await collect();
  return { ...site, news }[name];
}

/** Shown instead of a page when sadrzaj/ has a mistake; the build would stop with the same message. */
const problemPage = (problems) => `<!DOCTYPE html><html lang="hr"><meta charset="utf-8"><title>Greška u sadržaju</title>
<body style="max-width: 46rem; margin: 4rem auto; padding: 0 1rem; font: 1.05rem/1.6 system-ui"><h1>Greška u mapi sadrzaj/</h1>
<p>Stranica se ne bi objavila dok se ovo ne ispravi:</p><ul>${problems.map((p) => `<li><strong>${p.path}</strong>: ${p.message.replaceAll('<', '&lt;')}</li>`).join('')}</ul>`;

const PORT = Number(process.env.PORT ?? 8000);
const SRC = path.join(ROOT, 'src');

const TYPES = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8', '.md': 'text/markdown; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp',
  '.gif': 'image/gif', '.pdf': 'application/pdf', '.ico': 'image/x-icon', '.woff2': 'font/woff2',
};

async function resolveFile(urlPath) {
  const clean = decodeURIComponent(urlPath.split('?')[0]);
  const uploads = `/${UPLOADS_FOLDER}/`;
  const [base, rest] = clean.startsWith('/vijesti/') ? [NEWS_DIR, clean.slice(9)]
    : clean.startsWith(uploads) ? [path.join(ROOT, UPLOADS_FOLDER), clean.slice(uploads.length)]
    : [SRC, clean.slice(1)];
  let file = path.join(base, rest);
  if (file !== base && !file.startsWith(base + path.sep)) return null;
  try {
    if ((await stat(file)).isDirectory()) file = path.join(file, 'index.html');
    await stat(file);
    return file;
  } catch { return null; }
}

const server = http.createServer(async (req, res) => {
  const send = (status, type, body) => {
    res.writeHead(status, { 'content-type': TYPES[type], 'cache-control': 'no-store' });
    res.end(body);
  };
  try {
    const url = req.url.split('?')[0].slice(1) || 'index.html';
    const [, name] = url.match(/^data\/([a-z]+)\.json$/) ?? [];
    if (name) {
      const json = await data(name);
      return json ? send(200, '.json', JSON.stringify(json)) : send(404, '.html', 'Not found');
    }
    if (url === 'assets/css/theme.css') return send(200, '.css', await themeCss(await data('settings')));
    if (PAGES.includes(url)) {
      const [{ problems }, html] = await Promise.all([collect(), script('render.mjs', url).catch((error) => error)]);
      if (blocking(problems).length) return send(500, '.html', problemPage(blocking(problems)));
      if (html instanceof Error) throw html;
      return send(200, '.html', html);
    }
    const file = await resolveFile(req.url);
    if (!file) { res.writeHead(404); return res.end('Not found'); }
    if (path.basename(file) === 'index.html' && !/(\/|\.html)$/.test(`/${url}`)) {   // "/editor" → "/editor/"
      res.writeHead(302, { location: `/${url}/` });
      return res.end();
    }
    // The browser keeps the file, but asks every time whether it has changed
    const { mtimeMs, size } = await stat(file);
    const headers = { 'cache-control': 'no-cache', etag: `"${Math.round(mtimeMs)}-${size}"` };
    if (req.method === 'HEAD') { res.writeHead(200, { ...headers, 'content-length': size }); return res.end(); }
    if (req.headers['if-none-match'] === headers.etag) { res.writeHead(304, headers); return res.end(); }
    const content = await readFile(file);
    res.writeHead(200, { ...headers, 'content-type': TYPES[path.extname(file).toLowerCase()] ?? 'application/octet-stream' });
    res.end(content);
  } catch (error) {
    console.error(error);
    if (!res.headersSent) res.writeHead(500);
    res.end(String(error));
  }
});

// The server runs in a child process, and this one starts it again when its code changes
if (process.send) {
  server.on('error', (error) => {
    console.error(error.code === 'EADDRINUSE' ? `Na adresi http://localhost:${PORT} server već radi. Zaustavite ga (Ctrl + C u njegovu prozoru) pa pokušajte ponovno.` : error);
    process.exit(1);
  });
  server.listen(PORT, '127.0.0.1', () => process.send('ready'));
  process.on('disconnect', () => process.exit(0));   // never outlives the window it was started in
} else {
  let child;
  let timer;
  let restarting = false;
  const start = () => {
    restarting = false;
    child = fork(fileURLToPath(import.meta.url));
    child.on('exit', (code) => (restarting ? start() : process.exit(code ?? 0)));
  };
  start();
  child.once('message', () => console.log(`STEAM fanzin → http://localhost:${PORT}  (editor: /editor/)`));
  for (const folder of ['scripts', 'src/assets/js/lib']) {
    watch(path.join(ROOT, folder), () => {
      clearTimeout(timer);
      timer = setTimeout(() => { restarting = true; child.kill(); }, 200);
    });
  }
  for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => { child.kill(); process.exit(0); });
}
