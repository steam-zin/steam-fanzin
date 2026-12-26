// The fields for what cannot be typed straight on the page (pictures, months, people, colours…),
// made from the description in polja.js. They are shown in a card next to the thing that was clicked.
//
// Every field writes straight into the content it was made for and calls `form.changed()`.
// Adding, removing and moving items redraws the card (`form.redraw()`).

import { FIRST_SCHOOL_YEAR, SCHOOL_YEAR } from '../assets/js/lib/journal.js';
import { CATEGORY_COLORS, MAGAZINE_CATEGORY, categoryId, isCategory, thisSchoolYear } from '../assets/js/lib/news-file.js';
import { plainText } from '../assets/js/lib/markdown.js';
import { allPhases, entryName } from '../assets/js/lib/phases.js';
import { $, $$, sign } from './common.js';
import { locale, tr } from './jezik.js';
import { richBox } from './oblikovanje.js';
import { RICH_TEXTS, TEXT_GROUPS, isRich } from './polja.js';

/** Creates an element: h('button', { class: 'btn', onclick }, 'Text'). */
export function h(tag, props = {}, ...children) {
  const element = document.createElement(tag);
  for (const [name, value] of Object.entries(props)) {
    if (value == null || value === false) continue;
    if (name.startsWith('on')) element.addEventListener(name.slice(2), value);
    else if (name === 'value') element.value = value;
    else element.setAttribute(name, value === true ? '' : value);
  }
  element.append(...children.flat(Infinity).filter((child) => child != null && child !== false));
  return element;
}

const read = (owner, key) => (key === '' ? owner : owner[key]);
export function write(owner, key, value, optional) {
  if (key === '') { Object.assign(owner, value); return; }
  const empty = value === '' || value == null || (value.hr === '' && value.en === '');
  if (empty && optional) delete owner[key];
  else owner[key] = value;
}

const opened = new WeakSet();      // items of lists that are open, kept while the fields are redrawn
export const openItem = (item) => opened.add(item);

/**
 * The field for `owner[field.key]`. form: what the fields need from the editor:
 *   changed(), redraw(), close(), say(text), show(page, target), fileUrl(path), issues(), timeline(), partners(),
 *   categories(), namedCategory(): the one that is being named, nameCategory(category or null), addCategory(news),
 *   removeCategory(category), canRemoveCategory(category, news), isFixedCategory(category), lang(), translate(text, from, to),
 *   inLanguage({ hr, en }), choosePictures({ kind }, { multiple, current }) → [picture]: a file or a path (galerija.js),
 *   addImage(picture, { maxSize, folder, photo }) → { path, width, height }
 */
export function fieldElement(field, owner, form) {
  const element = (FIELDS[field.type] ?? FIELDS.text)(field, owner, form);
  if (field.half) element.classList.add('is-half');
  return element;
}

const labelled = (field, ...content) => h('label', { class: 'field' }, h('span', { class: 'field__label' }, field.label), content, field.hint && h('span', { class: 'hint' }, field.hint));
const group = (field, ...content) => h('div', { class: 'field', role: 'group', 'aria-label': field.label }, field.label && h('span', { class: 'field__label' }, field.label), content, field.hint && h('span', { class: 'hint' }, field.hint));

/** A text in both languages. */
function both(field, owner, form, long) {
  const row = (language, i) => {
    const value = read(owner, field.key)?.[language] ?? '';
    const label = `${field.label ?? tr('Tekst')}, ${tr(language === 'hr' ? 'hrvatski' : 'engleski')}`;
    const save = (text) => {
      write(owner, field.key, { hr: '', en: '', ...read(owner, field.key), [language]: text }, field.optional);
      form.changed();
    };
    const input = isRich(field) ? richBox({ value, lang: language, label, placeholder: field.placeholder?.[i], changed: save }) : h(long ? 'textarea' : 'input', {
      type: long ? null : 'text', rows: long ? Math.min(7, Math.max(3, Math.ceil(value.length / 55))) : null,
      lang: language, value, placeholder: field.placeholder?.[i], 'aria-label': label, oninput: () => save(input.value),
    });
    return h('div', { class: 'both__row' }, h('span', { class: 'both__lang', 'aria-hidden': 'true' }, language.toUpperCase()), input);
  };
  return group(field, h('div', { class: 'both' }, row('hr', 0), row('en', 1)));
}

const simple = (type, parse = (value) => value) => (field, owner, form) => {
  const input = h('input', {
    type, value: read(owner, field.key) ?? '', min: type === 'number' ? 1 : null, placeholder: field.placeholder,
    oninput: () => { write(owner, field.key, parse(input.value), field.optional); form.changed(); },
  });
  return labelled(field, input);
};

/** Opens the file picker and returns the chosen files. */
export function pick(accept, multiple = false) {
  return new Promise((resolve) => {
    const input = h('input', { type: 'file', accept, multiple, onchange: () => resolve([...input.files]), oncancel: () => resolve([]) });
    input.click();
  });
}

export async function useImage(picture, field, owner, form) {
  const image = await form.addImage(picture, field);
  write(owner, field.key, image.path);
  if (field.wide) write(owner, field.wide, image.width > image.height * 2 || null, true);
  if (field.part) write(owner, field.part, '', true);         // another picture: its middle again
  form.changed();
}

const fileBox = (onFiles, ...content) => {
  const box = h('div', {
    class: 'file-box',
    ondragover: (event) => { event.preventDefault(); box.classList.add('is-over'); },
    ondragleave: () => box.classList.remove('is-over'),
    ondrop: (event) => { event.preventDefault(); box.classList.remove('is-over'); onFiles([...event.dataTransfer.files]); },
  }, content);
  return box;
};

const monthNames = () => Array.from({ length: 12 }, (_, i) => new Date(2026, i, 15).toLocaleDateString(locale(), { month: 'long' }));

/** One per line → a list without the empty ones. */
const toLines = (text) => text.split('\n').map((line) => line.trim()).filter(Boolean);

/** "2026./2027.", "2025./2026."…: every school year of the journal to this one, or to a later one that the content knows; `next`: and one more. */
function schoolYears(form, { next = false } = {}) {
  const known = [...form.issues(), ...form.timeline(), ...form.partners().flatMap((partner) => partner.years ?? [])]
    .map(({ schoolYear }) => schoolYear).filter((year) => SCHOOL_YEAR.test(year ?? ''));
  const starts = [...known, FIRST_SCHOOL_YEAR, thisSchoolYear()].map((year) => Number(year.slice(0, 4)));
  const [first, last] = [Math.min(...starts), Math.max(...starts) + (next ? 1 : 0)];
  return Array.from({ length: last - first + 1 }, (_, i) => `${last - i}./${last - i + 1}.`);
}

/**
 * Under the name of a category while it is typed, on its chip on the page or in the card of a news: the name in the
 * other language and the colour. `done`: with Enter; `recolor(color)`: where the colour is seen at once.
 */
export function categoryRows(category, form, { done, recolor = () => {} }) {
  const { name } = category;
  const lang = form.lang();
  const other = lang === 'hr' ? 'en' : 'hr';
  const label = tr(other === 'en' ? 'Engleski prijevod' : 'Hrvatski tekst');
  const input = h('input', { type: 'text', lang: other, value: name[other], placeholder: label, 'aria-label': label,
    oninput: () => { name[other] = input.value; form.changed(); }, onkeydown: (event) => { if (event.key === 'Enter') done(); } });
  const translate = h('button', { type: 'button', class: 'pop__translate', title: tr('Prevedi automatski'), onclick: () => form.safely(async () => {
    if (!name[lang].trim()) return;
    translate.disabled = true;
    try { input.value = name[other] = await form.translate(name[lang].trim(), lang, other); form.changed(); } finally { translate.disabled = false; }
  }) }, tr('Prevedi'));

  const swatch = (color) => h('button', { type: 'button', class: 'swatches__one', 'data-color': color, style: `--color: ${color}`, 'aria-label': `${tr('Boja')} ${color}`, onclick: () => choose(color) });
  const picker = h('input', { type: 'color', 'aria-label': tr('Druga boja'), oninput: () => choose(picker.value) });
  const any = h('label', { class: 'swatches__one swatches__any', title: tr('Druga boja') }, picker);
  const swatches = CATEGORY_COLORS.map(swatch);
  function show(color) {
    const isOffered = CATEGORY_COLORS.includes(color);
    picker.value = color;
    any.style.setProperty('--color', isOffered ? null : color);
    any.classList.toggle('is-chosen', !isOffered);
    for (const button of swatches) button.setAttribute('aria-pressed', String(button.dataset.color === color));
  }
  function choose(color) { category.color = color; show(color); recolor(color); form.changed(); }
  show(category.color);

  return [
    !(other === 'hr' && form.isFixedCategory(category)) && h('div', { class: 'pop__row' }, h('span', { class: 'both__lang', 'aria-hidden': 'true' }, other.toUpperCase()), input, translate),
    h('div', { class: 'pop__row swatches', role: 'group', 'aria-label': tr('Boja') }, swatches, any),
  ];
}

/** The name of a category, typed on its chip in the card. */
function typedName(category, form, done) {
  const lang = form.lang();
  const element = h('span', {
    class: 'choice__name', contenteditable: 'plaintext-only', role: 'textbox', lang, 'aria-label': tr('Naziv'), 'data-hint': category.name[lang === 'hr' ? 'en' : 'hr'] || tr('Naziv'),
    oninput: () => {
      category.name[lang] = element.textContent.replace(/\s+/g, ' ');
      if (!element.textContent.trim()) element.replaceChildren();          // browsers leave a <br>
      form.changed();
    },
    onkeydown: (event) => { if (event.key === 'Enter') { event.preventDefault(); done(); } },
  }, category.name[lang]);
  if (element.contentEditable !== 'plaintext-only') element.contentEditable = 'true';      // older browsers
  requestAnimationFrame(() => { element.focus({ preventScroll: true }); getSelection().selectAllChildren(element); });
  return element;
}

const FIELDS = {
  text: simple('text'),
  url: simple('url'),
  number: simple('number', (value) => (value === '' ? '' : Number(value))),
  both: (field, owner, form) => both(field, owner, form, false),
  bothLong: (field, owner, form) => both(field, owner, form, true),

  lines(field, owner, form) {
    const lines = read(owner, field.key) ?? [];
    const area = h('textarea', { rows: Math.max(3, lines.length + 1), value: lines.join('\n'), oninput: () => { write(owner, field.key, toLines(area.value), field.optional); form.changed(); } });
    return labelled(field, area);
  },

  /** "2026-11" as two lists: not every browser has a field for months. */
  month(field, owner, form) {
    const [year, month] = (read(owner, field.key) ?? '').split('-');
    const now = new Date().getFullYear();
    const first = Math.min(now - 1, Number(year) || now);
    const select = (label, options, value) => { const element = h('select', { 'aria-label': `${field.label}, ${label}`, onchange: save }, options.map(([id, name]) => h('option', { value: id }, name))); element.value = value; return element; };
    const months = select(tr('mjesec'), [...(field.optional ? [['', field.optional]] : []), ...monthNames().map((name, i) => [String(i + 1).padStart(2, '0'), name])], month ?? '');
    const years = select(tr('godina'), Array.from({ length: now + 3 - first }, (_, i) => [String(first + i), locale() === 'hr-HR' ? `${first + i}.` : `${first + i}`]), year || String(now));
    function save() { years.hidden = !months.value; write(owner, field.key, months.value && `${years.value}-${months.value}`, field.optional); form.changed(); }
    years.hidden = !months.value;
    return group(field, h('div', { class: 'month' }, months, years));
  },

  date(field, owner, form) {
    const input = h('input', { type: 'date', value: read(owner, field.key), onchange: () => { if (input.value) { write(owner, field.key, input.value); form.changed(); form.redraw(); } } });
    return labelled(field, input);
  },

  /** One or more from kategorije.json, which are also added, named and removed here. With the journal also its phase, from "Tijek". */
  categories(field, news, form) {
    const isMagazine = () => news.categories.some((name) => categoryId(name) === MAGAZINE_CATEGORY);
    const isChosen = (category) => news.categories.some((name) => isCategory(name)(category));
    const named = form.namedCategory();
    const name = (category) => { form.nameCategory(category); form.redraw(); };
    const toggle = (category) => {
      form.nameCategory(null);
      news.categories = isChosen(category) ? news.categories.filter((other) => !isCategory(other)(category)) : [...news.categories, category.name.hr || category.name.en];
      if (!isMagazine()) news.phase = '';
      form.changed();
      form.redraw();
    };
    const tool = (title, name, category, action) => h('button', { type: 'button', class: `choice__tool is-${name}`, title: tr(title), 'aria-label': `${tr(title)}: ${form.inLanguage(category.name)}`, onclick: action }, sign(name));
    const chip = (category) => h('span', { class: `choice${category === named ? ' is-open' : ''}`, style: `--dot: ${category.color}` },
      category === named && !(form.lang() === 'hr' && form.isFixedCategory(category)) ? typedName(category, form, () => name(null))
        : h('button', { type: 'button', class: 'choice__name', 'aria-pressed': String(isChosen(category)), onclick: () => toggle(category) }, form.inLanguage(category.name)),
      tool('Uredi kategoriju', 'edit', category, () => name(category === named ? null : category)),
      form.canRemoveCategory(category, news) && tool('Ukloni', 'close', category, () => { form.removeCategory(category); form.redraw(); }));
    const choices = h('div', { class: 'field choices' }, form.categories().map(chip),
      h('button', { type: 'button', class: 'choices__add', onclick: () => { form.addCategory(news); form.redraw(); } }, `＋ ${tr('Nova kategorija')}`));
    const strip = named && h('div', { class: 'field pop__strip choices__strip' }, categoryRows(named, form, { done: () => name(null), recolor: (color) => $('.choice.is-open', choices).style.setProperty('--dot', color) }));

    const phases = isMagazine() ? Map.groupBy(allPhases(form.timeline()), ({ entry }) => entry) : new Map();
    const select = h('select', { onchange: () => { news.phase = select.value; form.changed(); } },
      h('option', { value: '' }, tr('bez faze')), [...phases].map(([entry, list]) => h('optgroup', { label: entryName(entry) }, list.map(({ id, phase }) => h('option', { value: id }, phase.title.hr)))));
    select.value = news.phase;
    return h('div', { class: 'fields' }, choices, strip, phases.size > 0 && labelled({ label: tr('Faza časopisa') }, select));
  },

  choice(field, owner, form) {
    const select = h('select', { onchange: () => { write(owner, field.key, select.value); form.changed(); } },
      field.options.map(([value, label]) => h('option', { value }, label)));
    select.value = read(owner, field.key);
    return labelled(field, select);
  },

  /** Of an issue: a click chooses it and closes the card. The next one is there too, for an issue that is being prepared. */
  schoolYear(field, owner, form) {
    return h('div', { class: 'looks looks--years' }, schoolYears(form, { next: true }).map((year) => h('button', {
      type: 'button', 'aria-pressed': String(read(owner, field.key) === year),
      onclick: () => { write(owner, field.key, year); form.changed(); form.close(); },
    }, year)));
  },

  color(field, owner, form) {
    const value = read(owner, field.key);
    const set = (color) => { write(owner, field.key, color.toLowerCase()); form.changed(); };
    const picker = h('input', { type: 'color', value, 'aria-label': field.label, oninput: () => { text.value = picker.value; set(picker.value); } });
    // Only a complete value is used, so the preview never loses its colours while typing
    const text = h('input', { type: 'text', value, maxlength: 7, 'aria-label': `${field.label}, ${tr('oznaka')}`, oninput: () => {
      if (/^#[0-9a-f]{6}$/i.test(text.value)) { picker.value = text.value; set(text.value); }
    }, onblur: () => { text.value = read(owner, field.key); } });
    return group(field, h('div', { class: 'color' }, picker, text));
  },

  presets(field, owner, form) {
    return h('div', { class: 'field presets' }, field.options.map(([name, colors]) => h('button', {
      type: 'button', class: 'btn btn--small',
      onclick: () => { Object.assign(read(owner, field.key), colors); form.changed(); form.redraw(); },
    }, h('i', { style: `background: ${colors.theme}` }), h('i', { style: `background: ${colors.themeDark}` }), name)));
  },

  /** As on the page: a click on the picture chooses another one, ✕ on it removes it. */
  image(field, owner, form) {
    const path = read(owner, field.key);
    const use = ([file]) => form.safely(async () => { if (file) { await useImage(file, field, owner, form); form.redraw(); } });
    const choose = async () => use(await form.choosePictures(field, { current: path }));
    return group(field, fileBox(use, path
      ? h('span', { class: 'file-box__picture' },
        h('button', { type: 'button', class: 'file-box__replace', 'data-tip': tr('Zamijeni sliku'), 'aria-label': tr('Zamijeni sliku'), onclick: choose }, h('img', { src: form.fileUrl(path), alt: '' })),
        field.optional && h('button', { type: 'button', class: 'file-box__remove', title: tr('Ukloni'), 'aria-label': tr('Ukloni'), onclick: () => { write(owner, field.key, '', true); form.changed(); form.redraw(); } }, sign('close')))
      : h('button', { type: 'button', class: 'btn btn--small btn--add', onclick: choose }, `＋ ${tr('Dodaj sliku')}`)));
  },

  /** Which part of the picture is seen in a box of the shape `field.ratio`: the frame is moved, and its corners make it smaller or larger. */
  part(field, owner, form) {
    const path = read(owner, field.image);
    if (!path) return null;
    const MOST = 4;                                   // the picture at most four times larger
    const ZOOM_KEYS = { '+': 1.25, '=': 1.25, '-': .8 };
    let [x, y, zoom = 1] = (read(owner, field.key) || field.initial || '50% 50%').split(' ').map(parseFloat);
    const clamp = (value, low = 0, high = 100) => Math.max(low, Math.min(high, value));
    const picture = h('img', { alt: '', draggable: 'false' });
    const frame = h('span', { class: 'part__frame', tabindex: '0', 'aria-label': `${tr(field.help)} ${tr('Za manji ili veći okvir povucite njegov kut.')}` },
      ...['nw', 'ne', 'sw', 'se'].map((corner) => h('i', { 'data-corner': corner })));
    const box = h('div', { class: 'part' }, picture, frame);
    const help = h('span', { class: 'hint' }, tr(field.help), ' ', tr('Za manji ili veći okvir povucite njegov kut.'));
    // In % of the picture: the frame while nothing is larger, the frame now, and how far it can move
    let whole = { width: 100, height: 100 };
    const size = () => ({ width: whole.width / zoom, height: whole.height / zoom });
    const room = () => ({ x: 100 - size().width, y: 100 - size().height });
    const corner = () => ({ left: (room().x * x) / 100, top: (room().y * y) / 100 });
    const draw = () => Object.assign(frame.style, { width: `${size().width}%`, height: `${size().height}%`, left: `${corner().left}%`, top: `${corner().top}%` });
    picture.addEventListener('load', () => {
      const shape = picture.naturalWidth / picture.naturalHeight;
      whole = { width: Math.min(100, (field.ratio / shape) * 100), height: Math.min(100, (shape / field.ratio) * 100) };
      draw();
    });
    picture.src = form.fileUrl(path);
    /** The frame with its top left corner there, as large as it is now. */
    const put = (left, top) => {
      if (room().x > .01) x = clamp((left / room().x) * 100);
      if (room().y > .01) y = clamp((top / room().y) * 100);
      draw();
      write(owner, field.key, `${Math.round(x)}% ${Math.round(y)}%${zoom > 1.005 ? ` ${zoom.toFixed(2)}` : ''}`);
      form.changed();
    };
    // Held where it was taken, a press beside it brings its middle there; a corner is pulled while the opposite one stays
    box.addEventListener('pointerdown', (event) => {
      if (event.button !== 0) return;
      event.preventDefault();
      const outer = box.getBoundingClientRect();
      const at = ({ clientX, clientY }) => ({ x: ((clientX - outer.left) / outer.width) * 100, y: ((clientY - outer.top) / outer.height) * 100 });
      const { left, top } = corner();
      const { width, height } = size();
      const point = at(event);
      let follow;
      if (event.target.dataset.corner) {
        const [west, north] = ['w', 'n'].map((side) => event.target.dataset.corner.includes(side));
        const stays = { x: west ? left + width : left, y: north ? top + height : top };
        const held = { x: point.x - (west ? left : left + width), y: point.y - (north ? top : top + height) };      // where in the corner it was taken
        const space = Math.min((west ? stays.x : 100 - stays.x) / whole.width, (north ? stays.y : 100 - stays.y) / whole.height);
        follow = (move) => {
          const pulled = { x: at(move).x - held.x, y: at(move).y - held.y };
          zoom = 1 / clamp(Math.max(Math.abs(pulled.x - stays.x) / whole.width, Math.abs(pulled.y - stays.y) / whole.height), 1 / MOST, Math.min(1, space));
          put(west ? stays.x - size().width : stays.x, north ? stays.y - size().height : stays.y);
        };
      } else {
        const grab = event.target === frame ? { x: point.x - left, y: point.y - top } : { x: width / 2, y: height / 2 };
        follow = (move) => put(at(move).x - grab.x, at(move).y - grab.y);
      }
      box.setPointerCapture(event.pointerId);
      frame.focus({ preventScroll: true });
      follow(event);
      box.addEventListener('pointermove', follow);
      const end = () => { box.removeEventListener('pointermove', follow); box.removeEventListener('pointerup', end); box.removeEventListener('pointercancel', end); };
      box.addEventListener('pointerup', end);
      box.addEventListener('pointercancel', end);
    });
    // Arrows move it, + and − make the picture larger or smaller around its middle
    frame.addEventListener('keydown', (event) => {
      const [across, down] = { ArrowLeft: [-5, 0], ArrowRight: [5, 0], ArrowUp: [0, -5], ArrowDown: [0, 5] }[event.key] ?? [];
      if (across === undefined && !ZOOM_KEYS[event.key]) return;
      event.preventDefault();
      if (across !== undefined) {
        x = clamp(x + across);
        y = clamp(y + down);
        put(corner().left, corner().top);
        return;
      }
      const middle = { x: corner().left + size().width / 2, y: corner().top + size().height / 2 };
      zoom = clamp(zoom * ZOOM_KEYS[event.key], 1, MOST);
      put(middle.x - size().width / 2, middle.y - size().height / 2);
    });
    return group(field, box, help);
  },

  list(field, owner, form) {
    const items = read(owner, field.key) ?? [];
    const save = () => { write(owner, field.key, items.length || !field.optional ? items : '', field.optional); form.changed(); form.redraw(); };

    const addOne = () => { items.push(field.create(items)); opened.add(items.at(-1)); save(); };
    const add = async () => {
      if (!field.addImages) { addOne(); return; }
      for (const file of await form.choosePictures(field.addImages, { multiple: true })) {
        const { path } = await form.addImage(file, field.addImages);
        items.push({ ...field.create(items), [field.addImages.key]: path });
        opened.add(items.at(-1));
      }
      save();
    };

    const row = (item, i) => {
      const [title, note] = field.summary(item);
      const move = (step) => () => { [items[i], items[i + step]] = [items[i + step], items[i]]; save(); };
      const remove = () => { items.splice(i, 1); save(); };
      // Inside the row that opens the item, so a click on them must not open it
      const tool = (title, name, action, props) => h('button', { type: 'button', title: tr(title), 'aria-label': tr(title), onclick: (event) => { event.preventDefault(); action(); }, ...props }, sign(name));
      const details = h('details', { open: opened.has(item), ontoggle: () => {
        if (details.open) { opened.add(item); fill(); } else opened.delete(item);
      } }, h('summary', {},
        field.thumb && h('span', { class: 'item__thumb' }, item[field.thumb] && h('img', { src: form.fileUrl(item[field.thumb]), alt: '', loading: 'lazy' })),
        h('span', { class: 'item__title' }, title, note && h('small', {}, note)),
        h('span', { class: 'item__tools' },
          tool('Pomakni gore', 'up', move(-1), { disabled: i === 0 }),
          tool('Pomakni dolje', 'down', move(1), { disabled: i === items.length - 1 }),
          tool('Ukloni', 'close', remove, { class: 'is-remove' }))));
      const fill = () => { if (details.childElementCount === 1) details.append(h('div', { class: 'fields' }, field.fields.map((part) => fieldElement(part, item, form)))); };
      if (details.open) fill();
      // The name of the item follows what is being typed
      details.addEventListener('input', () => {
        const [newTitle, newNote] = field.summary(item);
        details.querySelector('.item__title').replaceChildren(newTitle, ...(newNote ? [h('small', {}, newNote)] : []));
      });
      return h('li', { class: 'item' }, details);
    };

    return group(field,
      items.length > 0 && h('ol', { class: 'items' }, items.map(row)),
      h('div', { class: 'card__end' }, h('button', { type: 'button', class: 'btn btn--small btn--add', onclick: () => form.safely(add) }, `＋ ${field.add}`),
        field.addEmpty && h('button', { type: 'button', class: 'btn btn--small btn--add', onclick: addOne }, `＋ ${field.addEmpty}`)));
  },

  /** The school years of a partner, the newest first: a box for every one, with the people of that year one per line. */
  years(field, partner, form) {
    return group(field, h('div', { class: 'people' }, schoolYears(form).map((schoolYear) => {
      const names = partner.years?.find((year) => year.schoolYear === schoolYear)?.people;
      const save = (isOn) => {
        const people = toLines(area.value);
        const others = (partner.years ?? []).filter((year) => year.schoolYear !== schoolYear);
        partner.years = [...others, ...(isOn ? [people.length ? { schoolYear, people } : { schoolYear }] : [])].sort((a, b) => a.schoolYear.localeCompare(b.schoolYear));
        form.changed();
      };
      const area = h('textarea', {
        rows: Math.max(2, (names?.length ?? 0) + 1), value: names?.join('\n') ?? '', placeholder: tr('dr. sc. Ime Prezime'), 'aria-label': `${tr('Osobe')}, ${schoolYear}`,
        oninput: () => save(true),
      });
      const isOn = partner.years?.some((year) => year.schoolYear === schoolYear);
      const box = h('input', { type: 'checkbox', checked: isOn, onchange: () => { area.hidden = !box.checked; save(box.checked); if (box.checked) area.focus(); } });
      area.hidden = !isOn;
      return h('div', {}, h('label', { class: 'check' }, box, schoolYear), area);
    })));
  },

  /** Every label of the site, grouped by the section it is in, with a search. */
  texts(field, texts, form) {
    const groups = TEXT_GROUPS.map((group) => {
      const rows = Object.keys(texts).filter((key) => key.split('.')[0] === group.id).map((key) => {
        const long = texts[key].hr.length > 70;
        const cell = (language) => {
          const value = texts[key][language] ?? '';
          const label = `${plainText(texts[key].hr)}, ${tr(language === 'hr' ? 'hrvatski' : 'engleski')}`;
          const save = (text) => { texts[key] = { ...texts[key], [language]: text }; form.changed(); };
          if (RICH_TEXTS.includes(key)) return richBox({ value, lang: language, label, changed: save });
          const input = h(long ? 'textarea' : 'input', { type: long ? null : 'text', rows: long ? 4 : null, lang: language, value, 'aria-label': label, oninput: () => save(input.value) });
          return input;
        };
        const marks = texts[key].hr.match(/\{\w+\}/g);
        return h('div', { class: 'text-row', 'data-find': plainText(`${texts[key].hr} ${texts[key].en ?? ''}`).toLowerCase() }, cell('hr'), cell('en'),
          marks && h('span', { class: 'hint' }, tr('{marks} ostavite: ondje dođe broj.', { marks: marks.join(', ') })));
      });
      return rows.length && h('details', { class: 'text-group', ontoggle: (event) => event.target.open && form.show(group.page, group.target), onfocusin: () => form.show(group.page, group.target) },
        h('summary', {}, tr(group.title)), h('div', { class: 'text-row text-row--head', 'aria-hidden': 'true' }, h('span', {}, tr('Hrvatski')), h('span', {}, tr('Engleski'))), rows);
    }).filter(Boolean);

    const search = h('input', { type: 'search', placeholder: tr('Traži tekst…'), 'aria-label': tr('Traži tekst'), oninput: () => {
      const query = search.value.trim().toLowerCase();
      for (const element of groups) {
        const rows = $$('[data-find]', element);
        for (const row of rows) row.hidden = !!query && !row.dataset.find.includes(query);
        element.hidden = rows.every((row) => row.hidden);
        element.open = !!query && !element.hidden;
      }
    } });
    return h('div', { class: 'field' }, search, h('div', { class: 'text-groups' }, groups));
  },
};
