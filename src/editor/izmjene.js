// What is different between the published content and the one in the editor, like in git:
// differences() finds every changed value, textDifference() and articleDifference() show it (red: was,
// green: is), and merge() puts together the changes from two computers.

import { plainText, stripMarkdown } from '../assets/js/lib/markdown.js';
import { tr } from './jezik.js';
import { h } from './obrazac.js';

/** The same text for the same content, whatever the order of the fields. */
export const canonical = (value) => JSON.stringify(value, (_, part) => (part && typeof part === 'object' && !Array.isArray(part) ? Object.fromEntries(Object.entries(part).sort(([a], [b]) => (a < b ? -1 : 1))) : part));
const same = (a, b) => canonical(a) === canonical(b);

const isObject = (value) => value !== null && typeof value === 'object';
const isPair = (value) => isObject(value) && 'hr' in value;
const isEmpty = (value) => value == null || value === '' || value === false || (Array.isArray(value) && !value.length) || (isPair(value) && !value.hr && !value.en);
const INTERNAL = ['id', 'was', 'wide', 'demo'];        // follow from other fields

/** → [{ kind: 'changed' | 'added' | 'removed' | 'moved', place, lang, before, after }]; 'moved' also has `moved` and `sizes` (listDifferences). */
export function differences(before, after, place) {
  if (same(before, after) || (isEmpty(before) && isEmpty(after))) return [];
  if (isPair(before) || isPair(after)) {
    return ['hr', 'en'].filter((lang) => (before?.[lang] ?? '') !== (after?.[lang] ?? ''))
      .map((lang) => ({ kind: 'changed', place, lang, before: before?.[lang] ?? '', after: after?.[lang] ?? '' }));
  }
  if (Array.isArray(before ?? after)) return listDifferences(before ?? [], after ?? [], place);
  if (isObject(before ?? after)) {
    return [...new Set([...Object.keys(before ?? {}), ...Object.keys(after ?? {})])].filter((key) => !INTERNAL.includes(key))
      .flatMap((key) => differences(before?.[key], after?.[key], `${place}/${key}`));
  }
  return [{ kind: 'changed', place, before, after }];
}

const leaves = (value, path = '') => (isObject(value) ? Object.entries(value).flatMap(([key, part]) => leaves(part, `${path}/${key}`)) : [`${path}=${value}`]);
/** How much of one item is in the other, 0–1. */
function likeness(a, b) {
  const [first, second] = [a, b].map((item) => (isObject(item) && !isPair(item) ? leaves(item) : (isPair(item) ? item.hr : String(item)).split(/\s+/)));
  const shared = first.filter((part) => second.includes(part)).length;
  return shared / Math.max(first.length, second.length, 1);
}

/** Which items of two lists are the same ones, also when they were changed or moved: index after → index before. */
function matches(before, after) {
  const from = new Map();
  const free = new Set(before.keys());
  const isOther = (a, b) => isObject(a) && isObject(b) && (a.id !== b.id || a.was !== b.was);      // another one in the same place
  const take = (j, i) => { from.set(j, i); free.delete(i); };
  after.forEach((item, j) => { const i = [...free].find((index) => same(before[index], item)); if (i !== undefined) take(j, i); });
  after.forEach((item, j) => {
    if (from.has(j)) return;
    const [best] = [...free].map((i) => ({ i, score: likeness(before[i], item) + (i === j ? .1 : 0) })).sort((a, b) => b.score - a.score);
    if (best && (best.score > .4 || (best.i === j && before.length === after.length && !isOther(before[best.i], item)))) take(j, best.i);
  });
  return from;
}

/**
 * The positions of the most items that are still in the same order; the others were moved. Of two that changed
 * places, the one that is now in front is the one that was moved.
 */
function stayed(list) {
  const longest = list.map(() => 1);
  const previous = list.map(() => -1);
  const better = (m, n) => longest[m] + 1 > longest[n] || (longest[m] + 1 === longest[n] && list[m] < list[previous[n]]);
  list.forEach((value, n) => { for (let m = 0; m < n; m++) if (list[m] < value && better(m, n)) { longest[n] = longest[m] + 1; previous[n] = m; } });
  const ends = [...list.keys()].filter((n) => longest[n] === Math.max(...longest));
  const kept = new Set();
  for (let n = ends.sort((a, b) => list[a] - list[b])[0] ?? -1; n >= 0; n = previous[n]) kept.add(n);
  return kept;
}

/** 'moved': { moved: [{ item, from, to }] (indexes before and after), sizes: [before, after] } */
function listDifferences(before, after, place) {
  const from = matches(before, after);
  const gone = [...before.keys()].filter((i) => ![...from.values()].includes(i));
  const found = after.flatMap((item, j) => (from.has(j)
    ? isObject(item) ? differences(before[from.get(j)], item, `${place}/${j}`) : same(before[from.get(j)], item) ? [] : [{ kind: 'changed', place: `${place}/${j}`, before: before[from.get(j)], after: item }]
    : [{ kind: 'added', place: `${place}/${j}`, after: item }]));
  for (const i of gone) found.push({ kind: 'removed', place, before: before[i] });
  const order = [...from].sort(([a], [b]) => a - b);          // [index after, index before]
  const kept = stayed(order.map(([, i]) => i));
  const moved = order.filter((_, n) => !kept.has(n)).map(([j, i]) => ({ item: after[j], from: i, to: j }));
  if (moved.length) found.push({ kind: 'moved', place, moved, sizes: [before.length, after.length] });
  return found;
}

/**
 * Two versions of the same content, both made from `base`: whatever was changed, added or removed
 * in either of them is in the result. `clean`: false when both have changed the same thing (then `mine` stays).
 */
export function merge(base, mine, theirs) {
  const isSame = (a, b) => same(a, b) || (isEmpty(a) && isEmpty(b));
  if (isSame(mine, theirs) || isSame(base, mine)) return { value: theirs, clean: true };
  if (isSame(base, theirs)) return { value: mine, clean: true };
  if (Array.isArray(mine) && Array.isArray(theirs)) return mergeLists(base ?? [], mine, theirs);
  if (![mine, theirs].every((value) => isObject(value) && !Array.isArray(value))) return { value: mine, clean: false };
  const value = {};
  let clean = true;
  for (const key of new Set([...Object.keys(theirs), ...Object.keys(mine)])) {
    const part = merge(base?.[key], mine[key], theirs[key]);
    if (part.value !== undefined) value[key] = part.value;
    clean &&= part.clean;
  }
  return { value, clean };
}

function mergeLists(base, mine, theirs) {
  const sides = [mine, theirs].map((list) => ({ list, from: matches(base, list) }));
  const isInOrder = ({ list, from }) => { const order = [...list.keys()].filter((j) => from.has(j)).map((j) => from.get(j)); return order.every((i, n) => !n || i > order[n - 1]); };
  // The order is from the one who has moved something
  const [lead, other] = isInOrder(sides[0]) && !isInOrder(sides[1]) ? [sides[1], sides[0]] : sides;
  const indexIn = ({ from }, i) => [...from].find(([, index]) => index === i)?.[0];
  let clean = true;
  const result = [];                           // [{ value, j: its index in the other list }]
  lead.list.forEach((item, n) => {
    const i = lead.from.get(n);
    const j = i === undefined ? undefined : indexIn(other, i);
    if (j !== undefined) {
      const part = lead === sides[0] ? merge(base[i], item, other.list[j]) : merge(base[i], other.list[j], item);
      clean &&= part.clean;
      result.push({ value: part.value, j });
    } else if (i === undefined || !same(base[i], item)) {          // a new one; or changed here and removed there: it stays
      if (i !== undefined) clean = false;
      result.push({ value: item });
    }
  });
  other.list.forEach((item, j) => {
    const i = other.from.get(j);
    if (i !== undefined && (indexIn(lead, i) !== undefined || same(base[i], item))) return;
    if (i !== undefined) clean = false;
    if (i === undefined && result.some(({ value }) => same(value, item))) return;        // both have added the same
    const after = result.findLastIndex((entry) => entry.j !== undefined && entry.j < j);
    result.splice(after + 1 || (j ? result.length : 0), 0, { value: item, j });
  });
  return { value: result.map(({ value }) => value), clean };
}


// ---------- How it is shown -------------------------------------------------------------

/** Longest common part of two lists, as [{ kind: '', 'del' or 'ins', parts }]. */
function compare(a, b) {
  const width = b.length + 1;
  if (a.length * b.length > 4e6) return [{ kind: 'del', parts: a }, { kind: 'ins', parts: b }];
  const table = new Uint32Array((a.length + 1) * width);
  for (let i = a.length - 1; i >= 0; i--) for (let j = b.length - 1; j >= 0; j--) table[i * width + j] = a[i] === b[j] ? table[(i + 1) * width + j + 1] + 1 : Math.max(table[(i + 1) * width + j], table[i * width + j + 1]);
  const result = [];
  const add = (kind, part) => { if (result.at(-1)?.kind === kind) result.at(-1).parts.push(part); else result.push({ kind, parts: [part] }); };
  let i = 0;
  let j = 0;
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && a[i] === b[j]) { add('', a[i]); i++; j++; } else if (i < a.length && (j === b.length || table[(i + 1) * width + j] >= table[i * width + j + 1])) add('del', a[i++]);
    else add('ins', b[j++]);
  }
  return result;
}

const CONTEXT = 40;
/** Only the words next to a change: "… u školskoj knjižnici …" */
function context(text, first, last) {
  if (text.length <= (first || last ? CONTEXT : 2 * CONTEXT) + 10) return text;
  const start = first ? '' : text.slice(0, CONTEXT).replace(/\S*$/, '');
  const end = last ? '' : text.slice(-CONTEXT).replace(/^\S*/, '');
  return `${start}…${end}`;
}

/** Two texts, word by word. */
export function textDifference(before, after) {
  const words = (text) => text.match(/\s+|[^\s]+/g) ?? [];
  let parts = compare(words(before), words(after));
  const kept = parts.filter(({ kind }) => !kind).flatMap((part) => part.parts).join('').replace(/\s/g, '').length;
  if (kept < .3 * Math.max(before.length, after.length)) parts = [{ kind: 'del', parts: [before] }, { kind: 'ins', parts: [after] }].filter((part) => part.parts[0]);

  // Changed words next to each other are one change, not one for every word
  const shown = [];
  let change = null;
  const flush = () => {
    if (change) shown.push(...['del', 'ins'].filter((kind) => change[kind].trim()).map((kind) => h(kind, {}, change[kind])));
    change = null;
  };
  parts.forEach(({ kind, parts: list }, i) => {
    const text = list.join('');
    if (kind) { change ??= { del: '', ins: '' }; change[kind] += text; return; }
    if (change && !text.trim() && i < parts.length - 1) { change.del += text; change.ins += text; return; }
    flush();
    shown.push(context(text, i === 0, i === parts.length - 1));
  });
  flush();
  return shown;
}

/** A text with bold and italic words, without their marks. */
export function richDifference(before, after) {
  const [was, is] = [plainText(before), plainText(after)];
  return was === is ? h('p', {}, tr('Promijenjeno je samo oblikovanje.')) : textDifference(was, is);
}

/** A longer text: only the paragraphs that are different. */
export function articleDifference(before, after) {
  const blocks = (text) => text.split(/\n{2,}/).filter(Boolean).map(stripMarkdown);
  const parts = compare(blocks(before), blocks(after));
  const rows = [];
  for (let i = 0; i < parts.length; i++) {
    if (!parts[i].kind) continue;
    const next = parts[i + 1]?.kind ? parts[++i] : null;
    const was = (parts[next ? i - 1 : i].kind === 'del' ? parts[next ? i - 1 : i] : next)?.parts ?? [];
    const is = (parts[next ? i - 1 : i].kind === 'ins' ? parts[next ? i - 1 : i] : next)?.parts ?? [];
    for (let n = 0; n < Math.max(was.length, is.length); n++) rows.push(h('p', {}, textDifference(was[n] ?? '', is[n] ?? '')));
  }
  return rows.length ? rows : [h('p', {}, tr('Promijenjeno je samo oblikovanje.'))];
}
