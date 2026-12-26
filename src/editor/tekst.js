// A longer text (of a section, on "O projektu" or in a news), typed straight on the page. It is shown from Markdown
// (assets/js/lib/markdown.js); toMarkdown() turns the edited page back into it, and
// createWriter() is the small bar with bold, headings, lists… over the text. A shorter text (isRich in polja.js) has
// only bold and italic words: toInline() and the first two buttons of the bar.

import { renderMarkdown, richText } from '../assets/js/lib/markdown.js';
import { $, $$ } from './common.js';
import { tr } from './jezik.js';

const BLOCKS = 'p, div, h1, h2, h3, h4, h5, h6, ul, ol, li, blockquote, figure, table, tr, td, th, pre, section, article, header, footer, main, dl, dt, dd';
const SKIPPED = 'style, script, meta, link, title, template, button, svg, object, noscript';
const URL_IN_TEXT = /(\bhttps?:\/\/[^\s<]+)/;


// ---------- Page → Markdown ------------------------------------------------------------

/** The text as pieces with one style: [{ text, bold, italic, href }], { br } for a new line. */
function runsOf(node, style = {}, runs = []) {
  for (const child of node.childNodes) {
    if (child.nodeType === Node.TEXT_NODE) { runs.push({ ...style, text: child.nodeValue.replace(/\s+/g, ' ') }); continue; }
    if (child.nodeType !== Node.ELEMENT_NODE || child.matches(SKIPPED)) continue;
    if (child.nodeName === 'BR') { runs.push({ br: true }); continue; }
    const { fontWeight, fontStyle } = child.style ?? {};      // pasted from Google Docs or Word
    runsOf(child, {
      bold: fontWeight ? /bold|[6-9]00/.test(fontWeight) : style.bold || child.matches('b, strong'),
      italic: fontStyle ? fontStyle === 'italic' : style.italic || child.matches('i, em'),
      href: child.getAttribute('href') ?? style.href,
    }, runs);
  }
  return runs;
}

/** Characters that mean something in Markdown get a \ in front. */
const escapeText = (text) => text.split(URL_IN_TEXT).map((part, i) => (i % 2 ? part : part
  .replace(/\\/g, '\\\\').replace(/\*/g, '\\*').replace(/\[(?=[^\]]*\]\()/g, '\\[')
  .replace(/(^|[^\w_])_|_(?!\w)/g, (match) => match.replace('_', '\\_')))).join('');
const escapeStart = (line) => line.replace(/^(#{1,4}|[-•>])(?=\s|$)/, '\\$1').replace(/^>/, '\\>').replace(/^(\d+)([.)])(?=\s)/, '$1\\$2');

function inline(runs) {
  const pieces = [];
  for (const run of runs) {
    const last = pieces.at(-1);
    if (!run.text) continue;
    if (last && last.bold === run.bold && last.italic === run.italic && last.href === run.href) last.text += run.text;
    else pieces.push({ ...run });
  }
  // Bold around everything that is bold together, italics inside it; spaces stay outside the marks
  const wrap = (text, mark) => text.replace(/^(\s*)([\s\S]*\S)/, `$1${mark}$2${mark}`);
  let line = '';
  let strong = '';
  pieces.forEach(({ text, bold, italic, href }, i) => {
    const label = text.trim();
    let piece = escapeText(text);
    if (href && label) {
      const link = label === href.replace(/^https?:\/\//, '') || label === href ? href
        : `[${label.replace(/\[/g, '(').replace(/\]/g, ')')}](${href.replace(/\s/g, '%20').replace(/\(/g, '%28').replace(/\)/g, '%29')})`;
      piece = text.replace(label, () => link);
    }
    const around = `${text.startsWith(' ') ? ' ' : pieces[i - 1]?.text.at(-1) ?? ''}${text.endsWith(' ') ? ' ' : pieces[i + 1]?.text[0] ?? ''}`;
    if (italic && label && !/\w/.test(around)) piece = wrap(piece, '_');       // part of a word can't be in italics
    if (!bold) { line += piece; return; }
    strong += piece;
    if (!pieces[i + 1]?.bold) { line += strong.trim() ? wrap(strong, '**') : strong; strong = ''; }
  });
  return line.replace(/ {2,}/g, ' ').trim();
}

/** Lines of one paragraph. */
function linesOf(runs) {
  const lines = [[]];
  for (const run of runs) if (run.br) lines.push([]); else lines.at(-1).push(run);
  const text = lines.map(inline);
  while (text.length && !text.at(-1)) text.pop();
  while (text.length && !text[0]) text.shift();
  return text;
}
const oneLine = (element) => linesOf(runsOf(element)).filter(Boolean).join(' ');

const listLines = (list, mark = list.nodeName === 'OL' ? (n) => `${n}.` : () => '-') => [...list.children].flatMap((item) => {
  if (item.matches('ul, ol')) return listLines(item, mark);
  const own = item.cloneNode(true);
  for (const inner of $$('ul, ol', own)) inner.remove();
  const text = oneLine(own);
  return [...(text ? [text] : []), ...$$(':scope > ul, :scope > ol', item).flatMap((inner) => listLines(inner, mark).map((line) => line.replace(/^(-|\d+\.) /, '')))];
}).map((text, i) => `${mark(i + 1)} ${text.replace(/^(-|\d+\.) /, '')}`);

function blocksOf(root) {
  const blocks = [];
  let loose = [];
  const flush = () => {
    blocks.push(...linesOf(loose).map(escapeStart).join('\n').split(/\n{2,}/).filter(Boolean));       // an empty line makes a new paragraph
    loose = [];
  };
  for (const node of root.childNodes) {
    if (node.nodeType === Node.TEXT_NODE) { loose.push(...runsOf({ childNodes: [node] })); continue; }
    if (node.nodeType !== Node.ELEMENT_NODE || node.matches(SKIPPED)) continue;
    if (!node.matches(BLOCKS) && !node.querySelector(BLOCKS)) { loose.push(...runsOf({ childNodes: [node] })); continue; }
    flush();
    if (node.matches('.embed[data-src]')) blocks.push(node.dataset.src);
    else if (node.matches('h1, h2, h3, h4, h5, h6')) { const text = oneLine(node).replaceAll('**', ''); if (text) blocks.push(`${node.matches('h1, h2') ? '##' : '###'} ${text}`); }
    else if (node.matches('ul, ol')) { const lines = listLines(node); if (lines.length) blocks.push(lines.join('\n')); }
    else if (node.matches('blockquote')) { const inner = blocksOf(node); if (inner.length) blocks.push(inner.flatMap((block, i) => [...(i ? [''] : []), ...block.split('\n')]).map((line) => `> ${line}`.trimEnd()).join('\n')); }
    else if (!node.matches('figure')) blocks.push(...blocksOf(node));
  }
  flush();
  return blocks;
}

export const toMarkdown = (root) => blocksOf(root).join('\n\n');

/** A shorter text, in one line: only **bold** and _italic_. */
export const toInline = (root) => inline(runsOf(root).map(({ text = ' ', bold, italic }) => ({ text, bold: !!bold, italic: !!italic })));

/** What the browser may do in a shorter text. */
export const isAllowedInline = (inputType) => !/^(insertParagraph|insertLineBreak|format(?!Bold|Italic))/.test(inputType);

/** Whatever is copied, only its words stay, with bold and italic. */
export function pasteInline(doc, data) {
  const html = data.getData('text/html');
  const source = new DOMParser().parseFromString(html, 'text/html').body;
  if (!html) source.textContent = data.getData('text/plain');
  for (const block of $$(BLOCKS, source)) block.after(' ');
  const text = toInline(source);
  if (text) doc.execCommand('insertHTML', false, richText(text));
}


// ---------- The bar over the text ----------------------------------------------------------

const icon = (path) => `<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${path}</svg>`;
const TOOLS = [
  ['bold', 'Podebljano (Ctrl + B)', '<b>B</b>'],
  ['italic', 'Kurziv (Ctrl + I)', '<i>I</i>'],
  ['link', 'Poveznica', icon('<path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7"/>')],
  ['heading', 'Podnaslov'],
  ['list', 'Popis', icon('<path d="M9 6h12M9 12h12M9 18h12"/><path stroke-width="3" d="M4 6h.01M4 12h.01M4 18h.01"/>')],
  ['video', 'YouTube video', icon('<rect x="3" y="5" width="18" height="14" rx="3"/><path d="m10 9 5 3-5 3z"/>')],
];

/** The buttons for a shorter text. */
export const inlineTools = () => TOOLS.slice(0, 2).map(([name, title, sign]) => `<button type="button" data-write="${name}" title="${tr(title)}" aria-label="${tr(title)}" aria-pressed="false">${sign}</button>`).join('');

/** layer: the element over the page that holds the bar; typed(): the text has changed. */
export function createWriter(layer, { typed }) {
  const doc = layer.ownerDocument;
  const bar = doc.createElement('div');
  bar.className = 'edit-bar';
  bar.hidden = true;
  bar.innerHTML = `<div role="toolbar">${TOOLS.map(([name]) => `<button type="button" data-write="${name}"></button>`).join('')}</div>
    <form hidden><input type="text" inputmode="url"><button></button><button type="button" data-unlink></button></form>`;
  layer.append(bar);
  const [buttons, form] = bar.children;
  const [address, submit, unlink] = form.elements;

  let text = null;          // the element being written
  let isShort = false;      // only bold and italic
  let kept = null;          // where the cursor was while an address is typed
  let asking = null;        // 'link' or 'video'

  const run = (command, value = null) => doc.execCommand(command, false, value);
  const selection = () => doc.getSelection();
  const around = (selector) => {
    const node = selection().anchorNode;
    const element = node?.nodeType === Node.TEXT_NODE ? node.parentElement : node;
    const found = element?.closest?.(selector);
    return found && text?.contains(found) && found !== text ? found : null;
  };

  /** Under the header of the page, or right over the text (and the title over it) while its beginning is seen. A shorter text is never covered: without room over it the bar is under it. */
  function place() {
    if (!text) return;
    const box = text.getBoundingClientRect();
    const header = $('.site-header', doc)?.getBoundingClientRect().bottom ?? 0;
    const view = doc.defaultView;
    const over = text.previousElementSibling?.getBoundingClientRect();
    const top = over && over.bottom <= box.top && over.right > box.left ? over.top : box.top;
    const room = [top, box.top].map((edge) => edge - bar.offsetHeight - 14).find((place) => place >= header + 8);
    bar.style.top = `${Math.min(room ?? (isShort ? box.bottom + 14 : header + 8), view.innerHeight - bar.offsetHeight - 8)}px`;
    bar.style.left = `${Math.max(8, Math.min(box.left - 2, doc.documentElement.clientWidth - bar.offsetWidth - 8))}px`;
    bar.style.visibility = box.bottom < header + (isShort ? 0 : 60) || box.top > view.innerHeight ? 'hidden' : '';
  }

  function mark() {
    if (!text) return;
    const state = { bold: around('b, strong'), italic: around('i, em'), link: around('a'), heading: around('h2, h3'), list: around('ul, ol') };
    for (const button of $$('[data-write]', bar)) button.setAttribute('aria-pressed', String(!!state[button.dataset.write]));
  }

  /** Videos are moved and taken out as a whole. */
  function lock() {
    for (const block of $$('.embed', text)) block.contentEditable = 'false';
  }

  /** In the language of the page. */
  function relabel() {
    for (const [name, title, sign] of TOOLS) {
      const button = $(`[data-write="${name}"]`, bar);
      button.title = tr(title);
      button.setAttribute('aria-label', tr(title));
      button.innerHTML = sign ?? `<span>${tr(title)}</span>`;
    }
    buttons.setAttribute('aria-label', tr('Oblikovanje teksta'));
    address.setAttribute('aria-label', tr('Adresa'));
    submit.textContent = tr('U redu');
    unlink.textContent = tr('Ukloni');
  }

  /** `short`: a text with only bold and italic words. */
  function start(target, { short = false } = {}) {
    text = target;
    isShort = short;
    relabel();
    for (const [name] of TOOLS.slice(2)) $(`[data-write="${name}"]`, bar).hidden = short;
    run('defaultParagraphSeparator', 'p');
    run('styleWithCSS', false);
    if (!short && !text.firstElementChild) { text.innerHTML = '<p><br></p>'; selection().collapse(text.firstElementChild, 0); }
    lock();
    bar.hidden = false;
    closeForm();
    place();
    mark();
    Object.assign(history, { past: [], future: [], now: snapshot(), time: 0 });
  }

  function stop() {
    text = null;
    bar.hidden = true;
  }

  function closeForm() {
    asking = null;
    form.hidden = true;
    buttons.hidden = false;
  }

  function ask(what) {
    kept = selection().rangeCount ? selection().getRangeAt(0).cloneRange() : null;
    asking = what;
    const link = what === 'link' && around('a');
    address.value = link ? link.getAttribute('href') : '';
    address.placeholder = what === 'link' ? 'https://…' : tr('Adresa YouTube videa');
    unlink.hidden = !link;
    buttons.hidden = true;
    form.hidden = false;
    place();
    address.focus();
  }

  function restore() {
    text.focus({ preventScroll: true });
    if (kept) { selection().removeAllRanges(); selection().addRange(kept); }
  }

  /** The block of the text where the cursor is. */
  const currentBlock = () => {
    let node = selection().anchorNode;
    if (!node || !text.contains(node) || node === text) return text.lastElementChild;
    while (node.parentNode !== text) node = node.parentNode;
    return node;
  };

  /** A video, in its own place after the paragraph with the cursor. */
  function insertBlock(markdown, after = currentBlock()) {
    const template = doc.createElement('template');
    template.innerHTML = renderMarkdown(markdown, { keepSource: true });
    const blocks = [...template.content.children];
    if (!blocks.length) return;
    after.after(...blocks);
    if (after.matches('p') && !after.textContent.trim()) after.remove();
    const last = blocks.at(-1);
    if (!last.nextElementSibling) last.after(Object.assign(doc.createElement('p'), { innerHTML: '<br>' }));
    lock();
    selection().collapse(last.nextElementSibling, 0);
    last.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    changed();
  }

  function changed() { remember(true); typed(); place(); mark(); }

  // ---------- Lists, quotes and headings
  // Every browser's own commands make these differently, so the paragraphs are moved by hand.

  const element = (tag, ...nodes) => { const made = doc.createElement(tag); made.append(...nodes); return made; };
  const isEmptyBlock = (block) => !block.textContent.trim() && !$('img, br, [data-cursor]', block);

  /** Does something with the paragraphs; the cursor stays at the same letter. */
  function keepCursor(action) {
    const { anchorNode, anchorOffset, focusNode, focusOffset } = selection();
    if (!anchorNode || !text.contains(anchorNode)) { action(); return; }
    const start = { node: anchorNode, offset: anchorOffset, mark: element('span') };
    const end = { node: focusNode, offset: focusOffset, mark: element('span') };
    const isOnePlace = selection().isCollapsed;
    const isBackwards = !isOnePlace && selection().getRangeAt(0).startContainer === focusNode && selection().getRangeAt(0).startOffset === focusOffset;
    // The later place first, so that it doesn't move when the other one is marked
    for (const { node, offset, mark } of isOnePlace ? [start] : isBackwards ? [start, end] : [end, start]) {
      mark.dataset.cursor = '';
      const range = doc.createRange();
      range.setStart(node, offset);
      range.insertNode(mark);
    }
    action();
    const placeOf = ({ mark }) => [mark.parentNode, [...mark.parentNode.childNodes].indexOf(mark)];
    selection().setBaseAndExtent(...placeOf(start), ...placeOf(isOnePlace ? start : end));
    start.mark.remove();
    end.mark.remove();
    text.normalize();
  }

  /** The text is always made of paragraphs, headings, lists, quotes and videos, one after another. */
  function tidy(root = text) {
    let line = null;
    for (const node of [...root.childNodes]) {
      if (node.nodeType === Node.ELEMENT_NODE && node.matches(BLOCKS)) {
        line = null;
        if (node.matches('p, div:not(.embed)') && $(BLOCKS, node)) { tidy(node); node.replaceWith(...node.childNodes); }
        else if (node.matches('div:not(.embed)')) node.replaceWith(element('p', ...node.childNodes));
        else if (node.matches('blockquote')) tidy(node);
        else if (node.matches('h1')) node.replaceWith(element('h2', ...node.childNodes));
        continue;
      }
      if (node.nodeType === Node.TEXT_NODE && !node.nodeValue.trim() && !line) { node.remove(); continue; }
      if (!line) { line = element('p'); node.before(line); }
      line.append(node);
    }
    for (const block of [...root.children]) if (root.children.length > 1 && block.matches('p, h2, h3, ul, ol, blockquote') && isEmptyBlock(block)) block.remove();
  }

  /** Takes a line out of the list or the quote it is in; what was before and after it stays there. */
  function toParagraph(line) {
    const paragraph = element('p', ...line.childNodes);
    line.replaceWith(paragraph);
    while (paragraph.parentNode !== text) {
      const outside = paragraph.parentNode;
      const rest = outside.cloneNode(false);
      while (paragraph.nextSibling) rest.append(paragraph.nextSibling);
      outside.after(paragraph, rest);
      for (const part of [outside, rest]) if (isEmptyBlock(part)) part.remove();
    }
    return paragraph;
  }

  /** A list and a heading exclude each other; the same button takes a list or a heading away again. */
  function toggle(selector, make) {
    const isOn = !!around(selector);
    keepCursor(() => {
      tidy();
      const marks = $$('[data-cursor]', text);
      if (!marks.length) return;
      const range = doc.createRange();
      range.setStartBefore(marks[0]);
      range.setEndAfter(marks.at(-1));
      const lines = $$('p, h2, h3, li', text).filter((line) => !line.closest('.embed') && !$('p, li', line) && range.intersectsNode(line)).map(toParagraph);
      if (!isOn && lines.length) make(lines);
    });
  }
  function makeList(lines) {
    const before = lines[0].previousElementSibling;
    const after = lines.at(-1).nextElementSibling;
    const list = before?.matches('ul') ? before : element('ul');
    if (list !== before) lines[0].before(list);
    for (const line of lines) { list.append(element('li', ...line.childNodes)); line.remove(); }
    if (after?.matches('ul')) { list.append(...after.childNodes); after.remove(); }
  }


  // ---------- Undo while writing (the browser's own doesn't know about the changes made here)

  const history = { past: [], future: [], now: null, time: 0 };
  function snapshot() {
    const { anchorNode, anchorOffset } = selection();
    const path = [];
    if (anchorNode && text.contains(anchorNode)) for (let node = anchorNode; node !== text; node = node.parentNode) path.unshift([...node.parentNode.childNodes].indexOf(node));
    return { html: text.innerHTML, path, offset: anchorOffset };
  }
  /** `alone`: a step of its own; typed letters are joined until there is a pause. */
  function remember(alone) {
    const next = snapshot();
    if (next.html !== history.now.html) {
      if (alone || Date.now() - history.time > 700 || !history.past.length) history.past.push(history.now);
      history.time = alone ? 0 : Date.now();
      history.future = [];
    }
    history.now = next;
  }
  function step(from, to) {
    if (!from.length) return;
    to.push(history.now);
    history.now = from.pop();
    history.time = 0;
    text.innerHTML = history.now.html;
    const node = history.now.path.reduce((parent, index) => parent?.childNodes[index], text);
    if (node && history.now.offset <= (node.length ?? node.childNodes.length)) selection().collapse(node, history.now.offset);
    else { selection().selectAllChildren(text); selection().collapseToEnd(); }
    typed();
    place();
    mark();
  }

  function command(name) {
    switch (name) {
      case 'bold': case 'italic': run(name); break;
      case 'heading': toggle('h2, h3', (lines) => { for (const line of lines) line.replaceWith(element('h2', ...line.childNodes)); }); break;
      case 'list': toggle('ul, ol', makeList); break;
      case 'link': case 'video': ask(name); return;
    }
    changed();
  }

  bar.addEventListener('mousedown', (event) => { if (event.target !== address) event.preventDefault(); });     // the text keeps the cursor
  buttons.addEventListener('click', (event) => { const button = event.target.closest('[data-write]'); if (button && !button.disabled) command(button.dataset.write); });
  unlink.addEventListener('click', () => {
    restore();
    closeForm();
    const link = around('a');
    if (link) { link.replaceWith(...link.childNodes); changed(); }
  });
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    let url = address.value.trim();
    const what = asking;
    restore();
    closeForm();
    if (!url) return;
    if (!/^(https?:|mailto:)/i.test(url)) url = /^\S+@\S+\.\w+$/.test(url) ? `mailto:${url}` : /^[\w-]+(\.[\w-]+)+(\/|$)/.test(url) && !/\.html?($|[?#])/.test(url) ? `https://${url}` : url;
    if (what === 'video') { insertBlock(url); return; }
    const link = around('a');
    if (link) link.setAttribute('href', url);
    else if (selection().isCollapsed) { const label = url.replace(/^https?:\/\//, ''); run('insertHTML', `<a href="${url.replaceAll('"', '%22')}">${label.replaceAll('<', '&lt;')}</a>&nbsp;`); }
    else run('createLink', url);
    changed();
  });
  form.addEventListener('keydown', (event) => { if (event.key === 'Escape') { event.stopPropagation(); restore(); closeForm(); } });

  return {
    start, stop, place, mark, lock,
    element: bar,
    isOn: () => !!text,
    /** After every typed letter; `isFormat`: a word was made bold or italic, a step of its own. */
    written(isFormat = false) {
      if (isShort) { remember(isFormat); return; }
      const first = [...text.childNodes].find((node) => node.nodeType !== Node.TEXT_NODE || node.nodeValue.trim());
      if (!first?.matches?.(BLOCKS)) {           // everything was deleted, or typed where nothing was left
        keepCursor(() => { tidy(); if (!text.firstElementChild) text.append(element('p', element('br'))); });
      }
      remember(isFormat);
    },

    /** Keys that need help from here; returns true when the key was used up. */
    key(event) {
      if ((event.ctrlKey || event.metaKey) && !event.altKey && /^[zy]$/i.test(event.key)) {
        if (event.key.toLowerCase() === 'y' || event.shiftKey) step(history.future, history.past); else step(history.past, history.future);
        return true;
      }
      if (isShort || event.key !== 'Enter' || event.shiftKey) return false;
      const quote = around('blockquote');
      const block = quote && (around('p') ?? quote);
      if (quote && !block.textContent.trim()) {        // Enter in an empty line ends the quote
        const next = Object.assign(doc.createElement('p'), { innerHTML: '<br>' });
        quote.after(next);
        if (block !== quote) block.remove();
        if (!quote.textContent.trim()) quote.remove();
        selection().collapse(next, 0);
        changed();
        return true;
      }
      return false;
    },

    /** Whatever is copied (Word, Docs, a web page), only what a text can have stays. */
    paste(data) {
      if (isShort) { pasteInline(doc, data); changed(); return; }
      const html = data.getData('text/html');
      const markdown = html
        ? toMarkdown(new DOMParser().parseFromString(html, 'text/html').body)
        : data.getData('text/plain').replace(/\r\n?/g, '\n').split(/\n\s*\n/).map((part) => part.split('\n').map((line) => escapeStart(escapeText(line.trim()))).join('\n')).join('\n\n');
      const template = doc.createElement('template');
      template.innerHTML = renderMarkdown(markdown, { keepSource: true });
      const [only, more] = template.content.children;
      if (only?.matches('p') && !more) run('insertHTML', only.innerHTML);
      else if (only) run('insertHTML', template.innerHTML);
      lock();
      changed();
    },
  };
}
