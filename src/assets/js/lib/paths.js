// Resolves paths relative to the site root (the `src/` folder), so modules
// work the same from index.html and from editor/index.html.

export const SITE_ROOT = new URL('../../../', import.meta.url);

/** The public address of the website (used in the QR code). */
export const PUBLIC_ROOT = 'https://steamfanzin.com/';

/** "data/news.json" → absolute URL inside the site. Absolute URLs (blob:, https:) pass through. */
export function siteUrl(path = '') {
  return new URL(path, SITE_ROOT).href;
}

/** Public address of the current page, also when the site runs on localhost. */
export function publicPageUrl() {
  const page = new URL(location.href);
  page.hash = '';
  for (const name of ['lang', 'pregled']) page.searchParams.delete(name);
  const path = page.href.startsWith(SITE_ROOT.href) ? page.href.slice(SITE_ROOT.href.length) : '';
  return PUBLIC_ROOT + path.replace(/^index\.html/, '');
}
