// The page as a canvas: the real page is in the frame, and whatever is clicked on it is edited
// right there. Text is typed on the page itself, with the other language in a strip under it.
// What cannot be typed (pictures, months, people…) opens in a card next to the thing, and the
// items of a list get small buttons for moving and removing.
//
// On a button only its text is for typing: a click beside the text does what the button does on the
// site. Where a link leads is changed in the same strip (data-link).
//
// The templates say which value an element shows (data-edit, data-item, data-add: lib/edit.js;
// data-i18n: a text from tekstovi.json). The content itself is in editor.js, and the text of a
// news with its headings, pictures… in tekst.js.

import { plainText } from '../assets/js/lib/markdown.js';
import { CONTENT_FILES } from '../assets/js/lib/content.js';
import { PHOTO_SIZES, TALLEST_PHOTO } from '../assets/js/sections/blocks.js';
import { $, $$, sign } from './common.js';
import { locale, tr } from './jezik.js';
import { categoryRows, fieldElement, h, openItem, pick, useImage, write } from './obrazac.js';
import { richBox } from './oblikovanje.js';
import { isRich } from './polja.js';
import { similarLooks } from './sekcije.js';
import { createWriter, isAllowedInline, toInline, toMarkdown } from './tekst.js';

const GAP = 10;
const TEXTS = 'tekstovi.json/';
const CATEGORIES = `${CONTENT_FILES.categories}/`;
const EDITABLE = '[data-edit], [data-i18n]';
// Buttons that show something else on the page: they work as always
const SWITCHES = '[data-entry], [data-issue], [data-filter-field], [data-category], [data-more], [data-step], [data-index]:not([data-edit]), .nav-toggle';
const TEXT_BLOCK = '.prose[data-edit] > .embed';        // a video inside a text
const DOCUMENTS = '.pdf,.ppt,.pptx,.odp,.doc,.docx,.odt,.xls,.xlsx,.ods,.txt,.zip';

/** The text of an element as it is written in JSON, of a title, a name or a button. */
const sourceOf = (element) => [...element.childNodes].map((node) => {
  if (node.nodeType === Node.TEXT_NODE) return node.nodeValue;
  if (node.nodeName === 'BR') return ' ';
  const mark = /^(STRONG|B)$/.test(node.nodeName) ? '**' : /^(EM|I)$/.test(node.nodeName) ? '_' : '';
  return `${mark}${sourceOf(node)}${mark}`;
}).join('');
const clean = (text) => text.replace(/[ \t\r\n]+/g, ' ').trim();
/** A news and the page "O projektu" have a whole version in each language, so there is no strip with a translation under every text. */
const hasVersions = (place) => /^[^/]+\.md\//.test(place) || place.startsWith(`${CONTENT_FILES.about}/`);
const SECTION = '.block[data-item]';
const SECTION_FRAME = 14;     // px between the content of a section and its frame (.is-marked in platno.css)
const WIDE = '(min-width: 821px)';      // the size of a photo counts (pages.css); on a phone every photo is as wide as it fits
/** Between two pixels of the screen everything that is drawn is blurred. */
const wholePixel = (value) => Math.round(value * devicePixelRatio) / devicePixelRatio;
const nextFrame = () => new Promise((resolve) => requestAnimationFrame(resolve));

/**
 * editor: what the canvas needs from editor.js:
 *   locate(place) → { owner, key }, itemsWith(place) → the places of all items in its list, field(place), title(place), itemName(place), folder(place), form,
 *   lang(), setLang(code): the site; version(), setVersion(code): the open news or "O projektu", which can be in the other language,
 *   hold(on): no new content for the page while something is typed on it,
 *   add(place, template), addFiles(place, files), move(place, step) → the new place, remove(place), canRemove(place): a category,
 *   setLook(place, template), addText(place): a text that was taken away, removed(): offers to undo,
 *   openNews(id), follow(href), translate(text, from, to), translatePage(), shortcut(event), closed()
 */
export function createCanvas(frame, editor) {
  let doc;                 // the page in the frame
  let layer;               // buttons and labels drawn over the page
  let writer;              // the bar over a longer text
  let typing = null;       // { element, place, article, rich }: the text being typed
  let pop = null;          // { element, anchor, build, strip }: the open card or strip
  let hovered = null;      // place of the item under the pointer, or a picture inside the text of a news
  const { safely } = editor.form;

  const placesOf = (element) => (element.dataset.edit ?? TEXTS + element.dataset.i18n).split(' ');
  const valueAt = (place) => { const { owner, key } = editor.locate(place); return owner?.[key]; };
  const isNumber = (place) => editor.field(place).type === 'number';
  /** A text that has only Croatian in tekstovi.json is the same in both languages. */
  const isTranslated = (place) => !['text', 'number'].includes(editor.field(place).type) && !(place.startsWith(TEXTS) && valueAt(place)?.en === undefined);
  /** The category of which this is the name. */
  const categoryAt = (place) => (/^[^/]+\/\d+\/name$/.test(place) && place.startsWith(CATEGORIES) ? valueAt(place.replace(/\/name$/, '')) : null);
  const languageOf = (place) => (!isTranslated(place) ? 'hr' : hasVersions(place) ? editor.version() : editor.lang());

  function shownText(place) {
    const value = valueAt(place);
    if (value === null || typeof value !== 'object') return String(value ?? '');
    return value[languageOf(place)] || (hasVersions(place) ? '' : value.hr) || '';
  }

  /** Can it be typed on the page: one text, and nothing else in the element. */
  function isInline(element) {
    const places = placesOf(element);
    const field = editor.field(places[0]);
    if (field?.type === 'article') return true;
    if (categoryAt(places[0]) && editor.lang() === 'hr' && editor.form.isFixedCategory(categoryAt(places[0]))) return false;
    return places.length === 1 && ['text', 'number', 'both', 'bothLong'].includes(field?.type)
      && (isRich(field) ? clean(element.textContent) === clean(plainText(shownText(places[0]))) : clean(sourceOf(element)) === clean(shownText(places[0])));
  }
  /** The element that shows this value, the link that leads there, or the button that adds it. */
  const holderOf = (wanted) => $$(EDITABLE, doc).find((element) => placesOf(element).includes(wanted)) ?? $(`[data-link="${CSS.escape(wanted)}"], [data-add="${CSS.escape(wanted)}"]`, doc);
  const linkOf = (element) => element.closest('[data-link]')?.dataset.link;
  const pictureOf = (element) => placesOf(element).find((place) => editor.field(place)?.type === 'image');
  /** Where it is kept which part of the picture at this place is seen (of a whole news: of its photo), if it can be chosen. */
  function partOf(place) {
    if (typeof place !== 'string') return null;
    const picture = place.endsWith('.md') ? `${place}/image` : place;
    const { part } = editor.field(picture) ?? {};
    return part && valueAt(picture) ? picture.replace(/[^/]+$/, part) : null;
  }


  // ---------- Typing on the page --------------------------------------------------------

  /** Inside a <button> browsers don't let a text be typed, so meanwhile a copy of the button is in its place. → puts it back */
  function replaceButton(element) {
    const button = element.closest('button');
    if (!button) return null;
    const copy = doc.createElement('span');
    for (const name of ['class', 'style', 'role', 'aria-selected', 'aria-pressed']) if (button.hasAttribute(name)) copy.setAttribute(name, button.getAttribute(name));      // it looks the same
    button.before(copy);
    copy.append(...button.childNodes);
    button.hidden = true;
    return () => { button.append(...copy.childNodes); button.hidden = false; copy.remove(); };
  }

  /** The cursor where the pointer is; only needed where the browser can't do it by itself. */
  function cursorAt(element, { clientX, clientY }) {
    const at = doc.caretPositionFromPoint?.(clientX, clientY);
    const range = at ? null : doc.caretRangeFromPoint?.(clientX, clientY);
    const [node, offset] = at ? [at.offsetNode, at.offset] : [range?.startContainer, range?.startOffset];
    frame.contentWindow.focus();
    element.focus({ preventScroll: true });
    if (node && element.contains(node)) doc.getSelection().collapse(node, offset); else { doc.getSelection().selectAllChildren(element); doc.getSelection().collapseToEnd(); }
  }

  /** `select`: everything is selected; `event`: the press that started it. */
  function startTyping(element, { select = false, event } = {}) {
    const [place] = placesOf(element);
    close();
    if (categoryAt(place)) editor.form.nameCategory(categoryAt(place));
    editor.hold(true);
    const article = editor.field(place).type === 'article';
    const rich = isRich(editor.field(place));
    const restoreButton = replaceButton(element);
    typing = { element, place, article, rich, restoreButton };
    element.setAttribute('contenteditable', article || rich ? 'true' : 'plaintext-only');
    if (element.contentEditable !== element.getAttribute('contenteditable')) element.contentEditable = 'true';   // older browsers
    element.classList.add('is-typing');
    element.lang = languageOf(place);
    if (select) {
      frame.contentWindow.focus();
      element.focus({ preventScroll: true });
      if (article) doc.getSelection().collapse(element, 0); else doc.getSelection().selectAllChildren(element);
    }
    if (restoreButton && event) { event.preventDefault(); cursorAt(element, event); }
    if (article || rich) writer.start(element, { short: rich });
    if (article) { drawTools(); return; }
    if (linkOf(element) || (isTranslated(place) && !hasVersions(place))) openStrip(element, place);
    drawTools();
  }

  function typed() {
    const { element, place, article, rich } = typing;
    if (article) { setText(place, languageOf(place), toMarkdown(element)); return; }
    const text = rich ? toInline(element) : clean(sourceOf(element));
    if (!text) element.replaceChildren();     // browsers leave a <br>, and then it isn't empty
    setText(place, languageOf(place), text);
  }

  function setText(place, language, text) {
    const { owner, key } = editor.locate(place);
    const { type, optional } = editor.field(place);
    if (type === 'text') write(owner, key, text, optional);
    else if (type === 'number') write(owner, key, Number(text) || '', optional);
    else write(owner, key, place.startsWith(TEXTS) ? { ...owner[key], [language]: text } : { hr: '', en: '', ...owner[key], [language]: text }, optional);
    editor.form.changed();
  }

  function stopTyping() {
    if (!typing) return;
    const { element, article, rich, restoreButton } = typing;
    typing = null;
    if (article || rich) writer.stop();
    element.removeAttribute('contenteditable');
    element.removeAttribute('lang');
    element.classList.remove('is-typing');
    element.blur();
    restoreButton?.();
    editor.hold(false);
    drawTools();
  }

  /** Under the text being typed: the same text in the other language, and where the link leads. */
  function openStrip(element, place) {
    if (categoryAt(place)) { openCategory(element, place); return; }
    const translation = isTranslated(place) && !hasVersions(place) ? translationRow(element, place) : null;
    const link = linkOf(element);
    openPop({ anchor: element.closest('[role="tab"]') ?? element, strip: true, build: () => [translation, link && linkRow(link)] });      // under a tab, not over its year
    translation?.grow();
  }

  /** The name of a category in the other language, and its colour. */
  const openCategory = (element, place) => openPop({ anchor: element, strip: true, build: () => categoryRows(categoryAt(place), editor.form, { done: close }) });

  /** Names a category on its chip on the page "Vijesti"; false: it isn't there. `isMissing`: its translation is what has to be written. */
  function nameCategory(place, isMissing = false) {
    const name = () => $(`[data-edit="${CSS.escape(place)}"]`, doc);
    if (!name()) return false;
    if (name().closest('[data-more-menu]')) name().closest('button').click();           // the chosen one is always in the row
    reveal(name());
    if (isInline(name())) startTyping(name(), { select: true }); else { close(); editor.form.nameCategory(categoryAt(place)); openCategory(name(), place); }
    const input = isMissing && shownText(place) && $('input', pop.element);
    if (input && !input.value) { window.focus(); input.focus(); }
    return true;
  }

  function linkRow(place) {
    const { owner, key } = editor.locate(place);
    const field = editor.field(place);
    // A button always leads somewhere, so an empty address isn't kept
    const save = () => { const url = input.value.trim(); if (url) { write(owner, key, /^[\w-]+(\.[\w-]+)+(\/|$)/.test(url) ? `https://${url}` : url, field.optional); editor.form.changed(); } };
    const input = h('input', { type: 'url', value: owner[key] ?? '', placeholder: 'https://…', 'aria-label': field.label, oninput: save, onkeydown: (event) => { if (event.key === 'Enter') { event.preventDefault(); close(); } } });
    return h('div', { class: 'pop__row' }, h('span', { class: 'pop__link', title: field.label }), input);
  }

  function translationRow(element, place) {
    const other = editor.lang() === 'hr' ? 'en' : 'hr';
    const rich = isRich(editor.field(place));
    const value = valueAt(place)?.[other] ?? '';
    const label = tr(other === 'en' ? 'Engleski prijevod' : 'Hrvatski tekst');
    const written = () => { setText(place, other, clean(area.value)); grow(); };
    const keydown = (event) => {
      if (event.key === 'Enter') { event.preventDefault(); close(); }
      if (event.key === 'Tab') { event.preventDefault(); if (event.shiftKey) startTyping(element, { select: true }); else typeNext(element, 1); }
    };
    const area = rich ? richBox({ value, lang: other, label, placeholder: label, changed: written, keydown })
      : h('textarea', { rows: 1, lang: other, value, placeholder: label, 'aria-label': label, oninput: written, onkeydown: keydown });
    const translate = h('button', { type: 'button', class: 'pop__translate', title: tr('Prevedi automatski'), onclick: () => safely(async () => {
      translate.disabled = true;
      try { area.value = await editor.translate(shownText(place), editor.lang(), other, rich); setText(place, other, clean(area.value)); grow(); } finally { translate.disabled = false; }
    }) }, tr('Prevedi'));
    const grow = () => { if (rich) { placePop(); return; } area.style.height = 'auto'; area.style.height = `${area.scrollHeight + 2}px`; placePop(); };
    return Object.assign(h('div', { class: 'pop__row' }, h('span', { class: 'both__lang', 'aria-hidden': 'true' }, other.toUpperCase()), area, translate), { grow });
  }

  function typeNext(element, step) {
    // Inside an item the keys stay in it: after its last text the typing ends. The title of a section is a part of it, and the summary of a news.
    const item = (element.matches('.section-title, .article__summary') ? element.parentElement : element).closest('[data-item]');
    const all = $$(EDITABLE, item ?? doc).filter((other) => other === element || (other.checkVisibility?.({ visibilityProperty: true }) && isInline(other)));
    const next = all[all.indexOf(element) + step];
    if (!next) { close(); return; }
    reveal(next);
    startTyping(next, { select: true });
  }


  // ---------- Cards ---------------------------------------------------------------------

  /** `title`: without it there is only the content; `back`: to the menu this card was opened from. */
  function openPop({ title, anchor, build, strip = false, wide = false, back }) {
    closePop();
    const body = h('div', { class: strip ? 'pop__strip' : 'fields' });
    const element = h('section', { class: `pop${strip ? ' pop--strip' : ''}${wide ? ' pop--wide' : ''}`, role: 'dialog', 'aria-label': title ?? tr('Uređivanje') },
      title && h('header', { class: 'pop__head' }, back && h('button', { type: 'button', class: 'pop__back', 'aria-label': tr('Natrag'), onclick: back }, sign('left')), h('h2', {}, title), h('button', { type: 'button', class: 'pop__close', 'aria-label': tr('Zatvori'), onclick: close }, sign('close'))),
      body);
    pop = { element, body, anchor, build, strip, mark: anchor.dataset?.edit ?? anchor.dataset?.add };
    tip.hidden = true;
    document.body.append(element);
    redraw();
    new ResizeObserver(placePop).observe(body);
    if (title) $('.field:not(.choices) :is(input:not([type="checkbox"], [type="color"], [type="file"], [type="search"]), select, textarea)', body)?.focus({ preventScroll: true });
  }

  function redraw() {
    if (!pop) return;
    const scroll = pop.element.scrollTop;
    pop.body.replaceChildren(...[pop.build()].flat().filter(Boolean));
    placePop();
    pop.element.scrollTop = scroll;
  }

  function closePop() {
    pop?.element.remove();
    pop = null;
  }

  /** Ends whatever is being edited. */
  function close() {
    stopTyping();
    if (!pop) return;
    closePop();
    editor.closed();
  }

  /** The fields for the given places, next to the element that shows them. */
  function openCard(all, anchor) {
    const places = all.filter((place) => editor.field(place).type !== 'phase');      // it is a part of the categories
    const several = places.length > 1 && new Set(places.map(editor.field)).size === 1;      // the same list from more issues
    openPop({
      title: several || (places.length === 1 && editor.field(places[0]).title) ? editor.field(places[0]).title : editor.title(places[0]),
      anchor,
      build: () => places.map((place) => {
        const { owner, key } = editor.locate(place);
        const field = editor.field(place);
        const label = field.type !== 'list' ? field.label : several ? editor.itemName(place) : places.length > 1 ? field.title : null;
        return fieldElement({ ...field, key, label }, owner, editor.form);
      }),
    });
  }

  const boxOf = (element) => {
    const box = element.getBoundingClientRect();
    if (element.ownerDocument === document) return box;
    const outer = frame.getBoundingClientRect();
    const scale = outer.width / frame.offsetWidth;
    return new DOMRect(outer.left + box.left * scale, outer.top + box.top * scale, box.width * scale, box.height * scale);
  };

  /** Below the thing, else above, else beside it; always inside the window. */
  function placePop() {
    if (!pop) return;
    if (!pop.anchor.isConnected && pop.mark) pop.anchor = $$('[data-edit], [data-link], [data-add]', doc).find(({ dataset }) => [dataset.edit, dataset.link, dataset.add].includes(pop.mark)) ?? pop.anchor;
    if (!pop.anchor.isConnected) return;       // the thing is gone from the page: the card stays where it is
    const { element, strip } = pop;
    element.style.setProperty('--bar', `${element.offsetWidth - element.clientWidth - 2 * element.clientLeft}px`);      // how much the scrollbar takes: the sides stay even
    const stage = frame.parentElement.getBoundingClientRect();
    const box = boxOf(pop.anchor);
    if (!box.width && !box.height) return;     // hidden: the same
    const around = strip && pop.anchor.closest('.pop-card') && boxOf(pop.anchor.closest('.pop-card'));      // in a card of the page the strip stays inside it
    if (strip) element.style.width = `${around ? around.width - 2 * GAP : Math.max(Math.min(420, innerWidth - 20), Math.min(box.width + 20, 680))}px`;
    const { offsetWidth: width, offsetHeight: height } = element;
    const minTop = stage.top + GAP;
    const maxTop = Math.max(minTop, innerHeight - height - GAP);
    const maxLeft = Math.max(GAP, document.documentElement.clientWidth - width - GAP);

    let left = around ? around.left + GAP : strip ? box.left - 10 : box.left + box.width / 2 - width / 2;
    // The strip is over or under the bar with bold and italic too
    const bar = strip && writer.isOn() ? boxOf(writer.element) : box;
    let top = Math.max(box.bottom, bar.bottom) + GAP;
    if (top > maxTop) {
      const above = Math.min(box.top, bar.top) - GAP - height;
      if (above >= minTop) top = above;
      else if (!strip && box.right + GAP <= maxLeft) { left = box.right + GAP; top = box.top; }
      else if (!strip && box.left - GAP - width >= GAP) { left = box.left - GAP - width; top = box.top; }
    }
    element.style.left = `${wholePixel(Math.max(GAP, Math.min(left, maxLeft)))}px`;
    element.style.top = `${wholePixel(Math.max(minTop, Math.min(top, maxTop)))}px`;
    // The strip belongs to its text: it goes away with it when the page is scrolled
    element.style.visibility = strip && (box.bottom < stage.top || box.top > stage.bottom) ? 'hidden' : '';
  }


  // ---------- Pictures ----------------------------------------------------------------------

  const replacePicture = (place, files) => safely(async () => {
    const [picture] = files ?? await editor.form.choosePictures(editor.field(place), { current: valueAt(place) });
    if (!picture) return;
    const { owner, key } = editor.locate(place);
    await useImage(picture, { ...editor.field(place), key, folder: editor.folder(place) }, owner, editor.form);
    redraw();
  });


  // ---------- Items of lists --------------------------------------------------------------

  const itemAt = (place) => (typeof place === 'string' ? $(`[data-item="${CSS.escape(place)}"]`, doc) : place?.isConnected ? place : null);

  /** The page draws a new item a moment later. */
  async function drawn(place) {
    for (let i = 0; i < 60; i++) { if (itemAt(place)) return itemAt(place); await nextFrame(); }
    return null;
  }

  function reveal(element) {
    const quote = element.closest('.quote[hidden]');
    if (quote) $(`.quotes [data-index="${$$('.quote', doc).indexOf(quote)}"]`, doc)?.click();
    const { top, bottom, height } = element.getBoundingClientRect();
    const view = frame.contentWindow.innerHeight;
    if (top < 100 || bottom > view - 80) element.scrollIntoView({ block: height > view - 200 ? 'start' : 'center', behavior: 'smooth' });
  }

  /** The looks a section can change into, of those its page has. */
  const looksLike = (place) => similarLooks(valueAt(place), editor.field(place.replace(/\/\d+$/, '')).templates);

  /** The small drawings of the looks; `choose(id)`. */
  function openLooks(title, anchor, looks, choose, current) {
    openPop({ title, anchor, wide: true, build: () => h('div', { class: 'looks' }, looks.map(({ id, name, picture }) => {
      const button = h('button', { type: 'button', 'aria-pressed': current && String(id === current), onclick: () => { close(); safely(() => choose(id)); } }, h('span', {}, tr(name)));
      button.insertAdjacentHTML('afterbegin', picture);
      return button;
    })) });
  }

  async function addTo(place, button, template) {
    close();
    const field = editor.field(place);
    if (field.templates && !template) { openLooks(tr('Novi odjeljak'), button, field.templates, (id) => addTo(place, button, id)); return; }
    if (field.type === 'image') { replacePicture(place); return; }
    if (field.type === 'both') { editor.addText(place); const title = await drawn(place); if (title) { reveal(title); activate(title); } return; }
    if (field.type === 'url') { openPop({ anchor: button, strip: true, build: () => linkRow(place) }); $('input', pop.element).focus(); return; }
    if (field.type !== 'list' || (field.summary && field.addImages)) { openCard([place], button); return; }
    if (field.addFiles || field.addImages) { await editor.addFiles(place, field.addFiles ? await pick(DOCUMENTS, true) : await editor.form.choosePictures(field.addImages, { multiple: true })); return; }
    const added = editor.add(place, template);
    if (field.summary) { openItem(valueAt(added)); openCard([place], button); return; }      // items that are only seen in a card
    const item = await drawn(added);
    if (!item) return;
    const parts = [...(item.matches(EDITABLE) ? [item] : []), ...$$(EDITABLE, item)];
    reveal(item);
    const first = parts.find(isInline) ?? parts[0];
    if (first) activate(first);
  }

  async function runTool(name) {
    const place = hovered;
    clearTimeout(leaving);
    close();
    if (name === 'look') { const section = valueAt(place); openLooks(tr('Izgled'), tools, looksLike(place), (id) => editor.setLook(place, id), section.template); return; }
    if (name === 'edit') { hovered = null; nameCategory(`${place}/name`); return; }
    if (name === 'part') { openCard([partOf(place)], itemAt(place)); return; }
    if (typeof place === 'object') { moveBlock(place, name); drawTools(); return; }
    if (name === 'remove') { hovered = null; editor.remove(place); } else {
      hovered = editor.move(place, name === 'back' ? -1 : 1);
      calmUntil = Date.now() + 1500;         // the item has moved away from the pointer
      await nextFrame(); await nextFrame();
      const item = itemAt(hovered);
      if (item) reveal(item);
    }
    drawTools();
  }

  /** A video inside a text. */
  function moveBlock(block, name) {
    const article = block.closest('.prose');
    if (name === 'remove') block.remove();
    else if (name === 'back') block.previousElementSibling.before(block);
    else block.nextElementSibling.after(block);
    setText(article.dataset.edit, languageOf(article.dataset.edit), toMarkdown(article));
    if (name === 'remove') { hovered = null; editor.removed(); } else { calmUntil = Date.now() + 1500; reveal(block); }
  }

  const ARROWS = { row: ['left', 'right'], column: ['up', 'down'] };
  const tools = h('div', { class: 'edit-tools', hidden: true },
    h('button', { type: 'button', 'data-tool': 'back' }),
    h('button', { type: 'button', 'data-tool': 'on' }),
    h('button', { type: 'button', 'data-tool': 'look' }),
    h('button', { type: 'button', 'data-tool': 'edit' }, sign('edit')),
    h('button', { type: 'button', 'data-tool': 'part' }, sign('part')),
    h('button', { type: 'button', 'data-tool': 'remove' }, sign('close')));
  /** In the language of the page. */
  function relabel() {
    grip.title = tr('Povucite kut za manju ili veću fotografiju');
    const titles = ['Pomakni naprijed', 'Pomakni natrag', 'Promijeni izgled', 'Uredi kategoriju', 'Odaberi dio slike', 'Ukloni'];
    [...tools.children].forEach((button, i) => { button.title = tr(titles[i]); button.setAttribute('aria-label', tr(titles[i])); });
    tools.children[2].textContent = tr('Izgled');
  }
  const tip = h('div', { class: 'edit-tip', hidden: true });

  function drawTools() {
    drawGrip();
    const item = itemAt(hovered);
    const isBlock = typeof hovered === 'object';
    tools.hidden = !item?.checkVisibility() || (!isBlock && valueAt(hovered) === undefined) || (!!typing && !(typing.article && isBlock)) || !!item.closest('.drawings');
    if (tools.hidden) return;
    const isSection = item.matches(SECTION);
    const box = (isSection ? item.firstElementChild : item).getBoundingClientRect();
    const [first, second, look, change, part, remove] = tools.children;
    const isCategory = !isBlock && hovered.startsWith(CATEGORIES);      // their order follows from the news
    const all = isBlock ? [...item.parentElement.children] : editor.itemsWith(hovered);
    const index = all.indexOf(isBlock ? item : hovered);
    const sibling = isBlock ? null : itemAt(all[index ? index - 1 : index + 1]);
    // Quotes are shown one at a time, so the next one is hidden
    const isRow = item.matches('[role="tab"]') || (sibling && (sibling.hidden || Math.abs(sibling.getBoundingClientRect().top - box.top) < 8));
    [first, second].forEach((button, i) => { const name = ARROWS[isRow ? 'row' : 'column'][i]; if (button.firstChild?.dataset.sign !== name) button.replaceChildren(sign(name)); });
    first.hidden = second.hidden = isCategory || all.length < 2;                   // nowhere to move: the only item, the main picture of a news, a whole news
    first.disabled = index === 0; second.disabled = index === all.length - 1;
    change.hidden = !isCategory; remove.hidden = isCategory && !editor.canRemove(hovered);
    look.hidden = !isSection || looksLike(hovered).length < 2;
    part.hidden = !partOf(hovered);
    const { scrollX, scrollY } = frame.contentWindow;
    const put = (left, top) => { tools.style.left = `${wholePixel(left)}px`; tools.style.top = `${wholePixel(top)}px`; };
    if (isSection) {                     // over its content, on the corner of its frame; under the header while its top isn't seen
      const right = box.right - parseFloat(frame.contentWindow.getComputedStyle(item.firstElementChild).paddingRight) + SECTION_FRAME;
      const top = Math.max(box.top - SECTION_FRAME - 23, $('.site-header', doc).getBoundingClientRect().bottom + 6);
      put(Math.min(right, doc.documentElement.clientWidth - 6) + scrollX - tools.offsetWidth, Math.min(top, item.getBoundingClientRect().bottom - 44) + scrollY);
      return;
    }
    put(Math.min(box.right, doc.documentElement.clientWidth - 6) + scrollX - tools.offsetWidth, Math.max(0, box.top + scrollY - 23));
  }

  /** What a click does, on things that are not typed on the page. */
  function drawTip(element) {
    const text = !element || typing || pop ? '' : element.matches('[data-news]') ? tr('Uredi vijest') : isInline(element) ? ''
      : element.matches('.edit-add') ? '' : pictureOf(element) && placesOf(element).length === 1 ? tr('Zamijeni sliku') : tr('Uredi');
    tip.hidden = !text;
    if (!text) return;
    tip.textContent = text;
    const box = element.getBoundingClientRect();
    const { scrollX, scrollY } = frame.contentWindow;
    const inside = !!pictureOf(element) || element.matches('[data-news]');        // on a picture, else above the thing
    tip.style.left = `${box.left + scrollX + (inside ? 8 : -2)}px`;
    tip.style.top = `${inside ? Math.max(8, box.top) + scrollY + 8 : Math.max(0, box.top + scrollY - tip.offsetHeight - 6)}px`;
  }


  // ---------- The size of a photo in a section --------------------------------------------------

  /** The corner of the photo: dragged, the photo gets smaller or larger in its own shape (photoSize, see PHOTO_SIZES in blocks.js). */
  const grip = h('div', { class: 'edit-resize', hidden: true });
  let resizing = null;          // while the corner is dragged: { section, block, size } and how it is measured

  /** The section of the photo under the pointer, if its size can be changed. */
  function sizedSection() {
    const place = typeof hovered === 'string' && hovered.match(/^(.+\/sections\/\d+)\/photo$/)?.[1];
    const section = place && valueAt(place);
    return section?.photo && PHOTO_SIZES[section.template] && frame.contentWindow.matchMedia(WIDE).matches ? { section, block: itemAt(place) } : null;
  }

  function drawGrip() {
    const found = resizing ?? (!typing && !pop && sizedSection());
    const photo = found && $('.block__photo img', found.block);
    grip.hidden = !photo?.naturalWidth;
    if (grip.hidden) return;
    const box = photo.getBoundingClientRect();
    const isLeft = found.section.template === 'photo-right';      // the corner towards the text
    const { scrollX, scrollY } = frame.contentWindow;
    grip.classList.toggle('is-left', isLeft);
    grip.style.left = `${wholePixel((isLeft ? box.left : box.right) + scrollX)}px`;
    grip.style.top = `${wholePixel(box.bottom + scrollY)}px`;
  }

  /** Caught on the page, as every event here: what is in the layer loses its own listeners when another page is loaded into the frame. */
  function resize(event) {
    const found = event.target === grip && sizedSection();
    if (event.button !== 0 || !found) return;
    take(event);
    grip.setPointerCapture(event.pointerId);
    const { section, block } = found;
    const photo = $('.block__photo img', block);
    const container = block.firstElementChild;
    const style = frame.contentWindow.getComputedStyle(container);
    const width = container.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
    const [smallest, largest] = PHOTO_SIZES[section.template];
    const most = Math.max(smallest, Math.min(largest, Math.floor(((TALLEST_PHOTO * photo.naturalWidth) / photo.naturalHeight / width) * 100)));
    const pull = { photo: 2, 'photo-left': 1, 'photo-right': -1 }[section.template];     // a photo alone is in the middle and grows on both sides
    resizing = {
      section, block, size: section.photoSize, width, smallest, most, pull,
      start: photo.getBoundingClientRect().width - event.clientX * pull,          // its width is start + clientX * pull
      percent: new Intl.NumberFormat(locale(), { style: 'percent' }),
    };
    grip.classList.add('is-dragged');
  }

  function resized(event) {
    if (!resizing) return;
    if (!(event.buttons & 1)) { stopResizing(); return; }          // let go where the page doesn't hear it, outside the window
    const { block, width, smallest, most, start, pull, percent } = resizing;
    resizing.size = Math.min(most, Math.max(smallest, Math.round(((start + event.clientX * pull) / width) * 100)));
    block.classList.add('block--sized');
    block.style.setProperty('--photo-size', `${resizing.size}%`);
    grip.dataset.size = percent.format(resizing.size / 100);
    drawTools();
  }

  function stopResizing() {
    if (!resizing) return;
    const { section, size } = resizing;
    resizing = null;
    grip.classList.remove('is-dragged');
    delete grip.dataset.size;
    if (size !== section.photoSize) { section.photoSize = size; editor.form.changed(); }
    drawTools();
  }


  // ---------- Events on the page --------------------------------------------------------------

  function activate(element) {
    if (isInline(element)) { startTyping(element, { select: true }); return; }
    const places = placesOf(element);
    if (categoryAt(places[0])) { nameCategory(places[0]); return; }
    if (places.length === 1 && pictureOf(element)) { close(); replacePicture(places[0]); return; }
    close();
    const current = $('.is-current[data-item]', element);          // the illustration that is shown now
    if (current) openItem(valueAt(current.dataset.item));
    openCard(places, element.closest('[role="tab"]') ?? element);          // under a tab, not over it
  }

  const take = (event) => { event.preventDefault(); event.stopPropagation(); };
  /** On a tab its name and year, if it is the open one; the same with a category. */
  const target = (event) => { const element = event.target.closest(EDITABLE); return event.target.closest(SWITCHES) && !element?.closest('[role="tab"], [data-category][aria-pressed="true"]') ? null : element; };

  // The text becomes editable before the browser handles the press, so the cursor lands where it was clicked
  function press(event) {
    if (event.button !== 0 || layer.contains(event.target)) return;
    const element = target(event);
    if (typing && element === typing.element) return;
    close();
    if (element && isInline(element)) startTyping(element, { event });
  }

  function click(event) {
    const find = (selector) => event.target.closest(selector);
    if (find('[data-tool]')) { take(event); runTool(find('[data-tool]').dataset.tool); return; }
    if (find('[data-add]')) { take(event); safely(() => addTo(find('[data-add]').dataset.add, find('[data-add]'))); return; }
    if (find('[data-translate]')) { take(event); editor.translatePage(); return; }
    if (find('[data-version]')) { take(event); editor.setVersion(find('[data-version]').dataset.version); return; }
    if (find('[data-lang]')) { take(event); editor.setLang(find('[data-lang]').dataset.lang); return; }
    const element = target(event);
    if (!element && find(SWITCHES)) return;
    if (element) { take(event); if (element !== typing?.element) activate(element); return; }
    if (find('[data-news]') && !find('[data-read]')) { take(event); editor.openNews(find('[data-news]').dataset.news); return; }
    if (find('a:not([href^="#"], [download])')) { take(event); editor.follow(find('a').getAttribute('href')); }
  }

  function key(event) {
    if (typing?.article) {
      if (layer.contains(event.target)) return;
      if (writer.key(event) || event.key === 'Tab') event.preventDefault();
    } else if (typing) {
      if (layer.contains(event.target)) return;
      if (typing.rich && writer.key(event)) event.preventDefault();
      if (event.key === 'Enter') { event.preventDefault(); if (hasVersions(typing.place)) typeNext(typing.element, 1); else close(); }
      if (event.key === 'Tab') { event.preventDefault(); const area = !event.shiftKey && pop && $('textarea, input, .rich__text', pop.element); if (area) { window.focus(); area.focus(); } else typeNext(typing.element, event.shiftKey ? -1 : 1); }
    } else if (event.key === 'Enter' && event.target.matches?.(EDITABLE)) { take(event); activate(event.target); return; }
    if (event.key === 'Escape') { if (typing || pop) event.preventDefault(); close(); }      // the first one ends the typing, not the card of the page around it
    editor.shortcut(event, !!typing);
  }

  let leaving;
  let calmUntil = 0;           // after an item was moved, until the pointer reaches it again
  /** The buttons stay for a moment, so the pointer can reach them over another item. */
  function hoverItem(place) {
    clearTimeout(leaving);
    if (place === hovered) return;
    const change = () => { hovered = place; drawTools(); };
    if (hovered) leaving = setTimeout(change, Math.max(220, calmUntil - Date.now())); else change();
  }

  /** While the pointer is on its buttons, a section has a frame: that is what they move or remove. */
  function markSection(on) {
    $('.is-marked', doc)?.classList.remove('is-marked');
    const item = on && itemAt(hovered);
    if (item && item.matches(SECTION)) item.classList.add('is-marked');
  }

  function hover(event) {
    markSection(tools.contains(event.target));
    if (layer.contains(event.target)) { tip.hidden = true; hoverItem(hovered); return; }
    hoverItem(event.target.closest('[data-item]')?.dataset.item ?? event.target.closest(TEXT_BLOCK));
    drawTip(target(event) ?? (event.target.closest('[data-read]') ? null : event.target.closest('[data-news]')));
  }

  function drop(event) {
    event.preventDefault();
    const files = [...event.dataTransfer.files];
    const element = event.target.closest(`${EDITABLE}, [data-add]`);
    if (!files.length || !element) return;
    close();                                   // the page isn't drawn again while something is being typed
    if (element.dataset.add) { const field = editor.field(element.dataset.add); if (field.type === 'image') replacePicture(element.dataset.add, files); else if (field.addFiles || field.addImages) safely(() => editor.addFiles(element.dataset.add, files)); return; }
    const place = pictureOf(element);
    if (place) replacePicture(place, files);
  }

  let waiting = false;
  /** After the page has changed: everything that is drawn next to its elements moves with them. */
  function refresh() {
    if (waiting) return;
    waiting = true;
    requestAnimationFrame(() => {
      waiting = false;
      for (const element of $$('[data-i18n]:not([tabindex])', doc)) element.tabIndex = 0;
      drawTools();
      writer.place();
      placePop();
    });
  }

  /** A page was loaded into the frame. */
  function attach() {
    doc = frame.contentDocument;
    typing = null; hovered = null;
    if (pop && pop.anchor.ownerDocument !== document) closePop();
    doc.head.append(Object.assign(doc.createElement('link'), { rel: 'stylesheet', href: new URL('platno.css', import.meta.url).href }));
    layer = doc.createElement('div');
    layer.append(tools, tip, grip);
    relabel();
    doc.body.append(layer);
    writer = createWriter(layer, { typed: () => { if (typing?.article || typing?.rich) typed(); } });

    const on = (type, handler, options = true) => doc.addEventListener(type, handler, options);
    on('pointerdown', resize);
    on('pointermove', resized);
    on('pointerup', stopResizing);
    on('pointercancel', stopResizing);
    on('mousedown', press);
    on('click', click);
    on('keydown', key);
    on('mouseover', hover);
    doc.documentElement.addEventListener('mouseleave', () => { hoverItem(null); tip.hidden = true; markSection(false); });
    on('input', (event) => { if (!typing?.element.contains(event.target)) return; if (typing.article || typing.rich) writer.written(/^format/.test(event.inputType)); typed(); });
    on('focusout', (event) => {
      if (!typing?.element.contains(event.target)) return;
      if (!typing.article) { stopTyping(); return; }
      // The bar, a caption, or a window for choosing a picture: the text is still being written
      setTimeout(() => { if (typing && ![typing.element, layer].some((part) => part.contains(doc.activeElement))) stopTyping(); });
    });
    on('beforeinput', (event) => {
      if (layer.contains(event.target)) return;
      const blocked = typing?.article && !event.target.closest('figcaption') ? /^format(?!Bold|Italic)/ : /^(insertParagraph|insertLineBreak|format)/;
      if ((typing?.rich ? !isAllowedInline(event.inputType) : blocked.test(event.inputType)) || (typing && isNumber(typing.place) && /\D/.test(event.data ?? ''))) event.preventDefault();
    });
    on('paste', (event) => {
      if (!typing || layer.contains(event.target)) return;
      event.preventDefault();
      if (typing.article || typing.rich) writer.paste(event.clipboardData); else { const text = clean(event.clipboardData.getData('text/plain')); doc.execCommand('insertText', false, isNumber(typing.place) ? text.replace(/\D/g, '') : text); }
    });
    on('selectionchange', () => writer.mark());
    on('dragstart', (event) => event.preventDefault());
    on('dragover', (event) => event.preventDefault());
    on('drop', drop);
    on('scroll', () => { tip.hidden = true; writer.place(); placePop(); if (itemAt(hovered)?.matches?.(SECTION)) drawTools(); }, { passive: true, capture: true });
    frame.contentWindow.addEventListener('resize', refresh);
    new MutationObserver((changes) => { if (changes.some((change) => !layer.contains(change.target))) refresh(); })
      .observe(doc.body, { childList: true, subtree: true, characterData: true });
    refresh();
  }

  document.addEventListener('mousedown', (event) => {
    if (pop ? pop.element.contains(event.target) || (pop.anchor.ownerDocument === document && pop.anchor.contains(event.target)) : !typing) return;
    close();
  });
  addEventListener('keydown', (event) => { if (event.key === 'Escape') close(); });
  addEventListener('resize', placePop);

  return {
    attach, close, redraw, relabel, openCard, openPop, place: placePop,
    isOpen: (anchor) => pop?.anchor === anchor,
    isBusy: () => !!typing || !!pop,
    /** Scrolls to the thing that shows this value (or the list it is in) and frames it for a moment. */
    point(place) {
      for (let at = place; at.includes('/'); at = at.replace(/\/[^/]+$/, '')) {
        const found = (at === place && itemAt(at)) || holderOf(at) || itemAt(at);
        const element = found?.closest('[data-more-menu]') ? found.closest('[data-more]') : found;          // a category that doesn't fit in the row
        if (!element?.checkVisibility?.() && !element?.closest('.quote[hidden]')) continue;
        reveal(element);
        element.classList.add('is-pointed');
        setTimeout(() => element.classList.remove('is-pointed'), 2600);
        return true;
      }
      return false;
    },
    scrollTo: (selector) => $(selector, doc)?.scrollIntoView({ behavior: 'smooth' }),
    /** Opens the first of these places, with the others that are in the same object; false if the page doesn't show it (yet). */
    showPlace([place, ...others]) {
      if (categoryAt(place)) return nameCategory(place, true);
      const [, item, list] = place.match(/^((.+)\/\d+)\/\w+$/) ?? [];
      const holder = holderOf(place) ?? (list && holderOf(list));
      if (!holder) return false;
      reveal(holder);
      const typed = holder.dataset.link === place && !holder.matches(EDITABLE) ? $(EDITABLE, holder) : holder;
      if (typed.matches(EDITABLE) && isInline(typed)) {
        startTyping(typed, { select: true });
        if (holder.dataset.link === place) { window.focus(); $('.pop__link + input', pop.element).focus(); }
      }
      else if (holder.dataset.add) holder.click();
      else {
        const parent = place.replace(/[^/]+$/, '');
        if (item) openItem(valueAt(item));
        openCard(item ? placesOf(holder) : [place, ...others.filter((other) => other.replace(/[^/]+$/, '') === parent)], holder);
      }
      return true;
    },
  };
}
