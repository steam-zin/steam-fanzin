// A small, safe Markdown renderer for the longer texts (the sections of a news and of "O projektu").
// The editor (/editor/) shows them with the same code and turns what is typed back into Markdown
// (src/editor/tekst.js).
//
// Supported (everything such a text needs, nothing more):
//
//   empty line              new paragraph
//   ## Heading              heading (### smaller heading)
//   - item / 1. item        list
//   > quote                 quote (from a pasted text; the editor has no button for it)
//   **bold**  *italic*
//   [text](https://…)       link; an address on its own becomes a link
//   https://youtu.be/…      YouTube video (the address on a line of its own)
//   \*  25\. lipnja         a plain star, full stop…, without a meaning
//
// No dependencies and no DOM, so it also runs in Node.

export function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

/** Only allow web links, e-mail and paths inside the site. */
function safeUrl(url) {
  const value = url.trim();
  if (/^(https?:|mailto:)/i.test(value)) return value;
  if (/^[a-z][a-z0-9+.-]*:/i.test(value)) return null;   // javascript:, data:, …
  return value;
}

function youtubeId(line) {
  const match = line.trim().match(
    /^https?:\/\/(?:www\.|m\.)?(?:youtube\.com\/(?:watch\?v=|shorts\/|embed\/)|youtu\.be\/)([\w-]{11})\S*$/i,
  );
  return match?.[1] ?? null;
}

const ESCAPED = /\\([\\*_[\]#>.)•-])/g;

/** Inline formatting: links, bold, italic. Input is raw text. `links`: false leaves the addresses as they are written. */
export function renderInline(text, { links = true } = {}) {
  const slots = [];
  const keep = (html) => `\u0000${slots.push(html) - 1}\u0000`;

  let out = String(text ?? '').replaceAll('\u0000', '').replace(ESCAPED, (_, char) => keep(escapeHtml(char)));

  // [label](url)
  if (links) out = out.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (whole, label, url) => {
    const href = safeUrl(url);
    if (!href) return whole;
    const external = /^https?:/i.test(href);
    return keep(`<a href="${escapeHtml(href)}"${external ? ' target="_blank" rel="noopener"' : ''}>${escapeHtml(label)}</a>`);
  });

  // bare https://… addresses
  out = out.replace(/\bhttps?:\/\/[^\s<]+[^\s<.,;:!?)"']/g, (url) =>
    keep(!links ? escapeHtml(url) : `<a href="${escapeHtml(url)}" target="_blank" rel="noopener">${escapeHtml(url.replace(/^https?:\/\//, ''))}</a>`));

  out = escapeHtml(out)
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/(^|[^*\w])\*(?!\s)(.+?)(?<!\s)\*(?!\w)/g, '$1<em>$2</em>')
    .replace(/(^|[^_\w])_(?!\s)(.+?)(?<!\s)_(?!\w)/g, '$1<em>$2</em>');

  // An escaped character can be inside a link, so a kept part may hold another one
  for (let depth = 0; depth < 3 && out.includes('\u0000'); depth++) out = out.replace(/\u0000(\d+)\u0000/g, (_, index) => slots[Number(index)]);
  return out;
}

/**
 * Render Markdown to HTML.
 * `keepSource`: videos remember how they are written in the text (for the editor).
 */
export function renderMarkdown(text, { keepSource = false } = {}) {
  const source = (value) => (keepSource ? ` data-src="${escapeHtml(value)}"` : '');
  const lines = String(text ?? '').replace(/\r\n?/g, '\n').split('\n');
  const html = [];
  let paragraph = [];
  let list = null;      // { tag, items }
  let quote = [];

  const flushParagraph = () => {
    if (paragraph.length) html.push(`<p>${paragraph.map(renderInline).join('<br>')}</p>`);
    paragraph = [];
  };
  const flushList = () => {
    if (list) html.push(`<${list.tag}>${list.items.map((item) => `<li>${renderInline(item)}</li>`).join('')}</${list.tag}>`);
    list = null;
  };
  const flushQuote = () => {
    if (quote.length) html.push(`<blockquote><p>${quote.map(renderInline).join('<br>')}</p></blockquote>`);
    quote = [];
  };
  const flushAll = () => { flushParagraph(); flushList(); flushQuote(); };

  for (const raw of lines) {
    const line = raw.trimEnd();
    const trimmed = line.trim();

    if (!trimmed) { flushAll(); continue; }

    const heading = trimmed.match(/^(#{1,4})\s+(.+)$/);
    if (heading) {
      flushAll();
      const tag = heading[1].length >= 3 ? 'h3' : 'h2';
      html.push(`<${tag}>${renderInline(heading[2])}</${tag}>`);
      continue;
    }

    const video = youtubeId(trimmed);
    if (video) {
      flushAll();
      html.push(`<div class="embed"${source(trimmed)}><iframe src="https://www.youtube-nocookie.com/embed/${video}" title="YouTube video" loading="lazy" allowfullscreen allow="accelerometer; encrypted-media; gyroscope; picture-in-picture"></iframe></div>`);
      continue;
    }

    const bullet = trimmed.match(/^[-*•]\s+(.+)$/);
    const ordered = trimmed.match(/^\d+[.)]\s+(.+)$/);
    if (bullet || ordered) {
      flushParagraph(); flushQuote();
      const tag = bullet ? 'ul' : 'ol';
      if (list && list.tag !== tag) flushList();
      list ??= { tag, items: [] };
      list.items.push((bullet ?? ordered)[1]);
      continue;
    }

    const quoted = trimmed.match(/^>\s?(.*)$/);
    if (quoted) {
      flushParagraph(); flushList();
      quote.push(quoted[1]);
      continue;
    }

    // A non-list line right after a list item continues that item
    if (list) { list.items[list.items.length - 1] += ` ${trimmed}`; continue; }
    if (quote.length) flushQuote();
    paragraph.push(trimmed);
  }

  flushAll();
  return html.join('\n');
}

/** Plain text (for search and reading time). */
export function stripMarkdown(text) {
  return String(text ?? '')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/[#>*_\\]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

// ---------- Shorter texts: only **bold** and _italic_ words ----------------------------
// Goals, phases, quotes, the footer… (`isRich` in src/editor/polja.js: which ones)

export const richText = (text) => renderInline(text, { links: false });

const SIGNS = { '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': "'" };
const wordsIn = (html) => html.replace(/<[^>]*>/g, '').replace(/&(?:amp|lt|gt|quot|#39);/g, (sign) => SIGNS[sign]);
/** The same text without bold and italic, for attributes and names. */
export const plainText = (text) => wordsIn(richText(text));

/** A longer text (Markdown) as such a shorter one: the paragraphs and lines stay; links are only words and videos go away. */
export const toRich = (text) => String(text ?? '').split(/\r?\n/)
  .filter((line) => !youtubeId(line))
  .map((line) => line.trim().replace(/^(?:#{1,4}|>)\s+/, '').replace(/^[-*•]\s+/, '• ')
    .replace(/(?<!\\)\[([^\]]+)\]\(([^)\s]+)\)/g, '$1').replace(/\bhttps?:\/\/(?=\S)/g, ''))
  .join('\n').replace(/\n{3,}/g, '\n\n').trim();

const oneLine = (text) => String(text ?? '').trim().replace(/([\p{L}\p{N}][*_]*)\n{2,}(?!•)/gu, '$1 – ').replace(/\s+/g, ' ');
/** How many characters stay: whole words, and all of a text that is only a little longer. */
const cutAt = (line, max) => (line.length <= max * 1.2 ? line.length : line.slice(0, max + 1).replace(/[\s.,;:–-]*\s\S*$/, '').length);

/** In one line ("Heading – Text"), without bold and italic. */
export function shorten(text, max) {
  const line = plainText(oneLine(text));
  const length = cutAt(line, max);
  return length < line.length ? `${line.slice(0, length)}…` : line;
}

/** The same as HTML, with bold and italic: { html, isCut }. */
export function shortenRich(text, max) {
  const html = richText(oneLine(text));
  const line = wordsIn(html);
  const length = cutAt(line, max);
  if (length >= line.length) return { html, isCut: false };
  let count = 0;
  let cut = '';
  const open = [];
  for (const [part] of html.matchAll(/<[^>]*>|&[#\w]+;|[^<&]/g)) {
    if (part[0] !== '<' && ++count > length) break;
    if (part.startsWith('</')) open.pop(); else if (part[0] === '<') open.push(part.slice(1, -1));
    cut += part;
  }
  return { html: `${cut}…${open.reverse().map((tag) => `</${tag}>`).join('')}`, isCut: true };
}
