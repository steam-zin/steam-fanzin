// Small formatting helpers shared by the website and the news editor.

export { escapeHtml } from './markdown.js';

/**
 * "50% 30% 1.6": which part of a picture is seen in a frame of another shape, and how much larger (chosen in the editor).
 * The picture covers the frame (object-fit: cover) and grows from the same point; the frame must hide what is outside it.
 */
export function partCss(value) {
  const [, x, y, zoom] = String(value ?? '').match(/^(\d{1,3})% (\d{1,3})%(?: (\d(?:\.\d{1,2})?))?$/) ?? [];
  if (!x) return '';
  const point = `${x}% ${y}%`;
  return zoom > 1 ? `object-position: ${point}; transform-origin: ${point}; scale: ${zoom}` : `object-position: ${point}`;
}
export const partStyle = (value) => (partCss(value) && ` style="${partCss(value)}"`);

/** "2026-07-01" → "1. srpnja 2026." / "1 July 2026" */
export function formatDate(isoDate, language = 'hr') {
  const date = new Date(`${isoDate}T12:00:00`);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString(language === 'en' ? 'en-GB' : 'hr-HR', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

/** Approximate reading time in minutes (at least 1). */
export function readingMinutes(text) {
  const words = String(text ?? '').trim().split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.round(words / 200));
}
