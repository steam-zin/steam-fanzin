// Texts in two languages.
//
// All texts are in sadrzaj/tekstovi.json: { "goals.title": { "hr": "…", "en": "…" } }.
// Pages and templates only name them:
//   <h2 data-i18n="goals.title"></h2>                  → text content
//   <img alt="" data-i18n-alt="article.photo">          → attribute
//   t('news.all')                                       → inside JS templates
//   localize({ hr: '…', en: '…' })                      → bilingual data (news, phases)
// **word** in a text is shown in bold.
//
// Switching language fires a `i18n:change` event on `document`; sections that
// render from data listen for it and re-render.

import { loadJson } from './data.js';
import { escapeHtml } from './format.js';

export const LANGUAGES = ['hr', 'en'];
const SOURCE_LANGUAGE = 'hr';
const STORAGE_KEY = 'steamfanzin:lang';
const TRANSLATABLE_ATTRIBUTES = ['alt', 'aria-label', 'title', 'placeholder', 'content'];

let language = detectLanguage();
let texts = {};

function detectLanguage() {
  const fromUrl = new URLSearchParams(location.search).get('lang');
  if (LANGUAGES.includes(fromUrl)) return fromUrl;
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (LANGUAGES.includes(stored)) return stored;
  } catch { /* storage blocked: ignore */ }
  return SOURCE_LANGUAGE;
}

export function getLanguage() {
  return language;
}

/** For Node (scripts/render.mjs) and the editor's preview; a page in the browser loads them itself. */
export function setTexts(value) { texts = value; }

/** For the editor: a template in the other language than the page (the English version of a news on a Croatian page). */
export function inLanguage(code, make) {
  const before = language;
  language = code ?? language;
  try { return make(); } finally { language = before; }
}

/** A text in the current language. `fallback` is for what is not in the file. */
export function t(key, fallback = '') {
  return texts[key]?.[language] || texts[key]?.[SOURCE_LANGUAGE] || fallback;
}

export const richText = (text) => escapeHtml(text).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');

/** Pick the current language from a { hr, en } object; falls back to Croatian. */
export function localize(value) {
  if (value == null) return '';
  if (typeof value === 'string') return value;
  return value[language] || value[SOURCE_LANGUAGE] || '';
}

/** Writes the texts into every [data-i18n] / [data-i18n-*] element inside `root`. */
export function applyTranslations(root = document) {
  for (const el of root.querySelectorAll('[data-i18n]')) {
    const html = richText(t(el.dataset.i18n));
    if (el.innerHTML !== html) el.innerHTML = html;
  }
  for (const attribute of TRANSLATABLE_ATTRIBUTES) {
    for (const el of root.querySelectorAll(`[data-i18n-${attribute}]`)) el.setAttribute(attribute, t(el.getAttribute(`data-i18n-${attribute}`)));
  }
}

export async function initI18n() {
  texts = await loadJson('texts');
  document.documentElement.lang = language;
  applyTranslations();
}

/**
 * Switch language. `persist: false` is used by the editor's preview so it does
 * not change the visitor language stored in the browser.
 */
export async function setLanguage(code, { persist = true } = {}) {
  if (!LANGUAGES.includes(code) || code === language) return;

  language = code;

  if (persist) {
    try { localStorage.setItem(STORAGE_KEY, code); } catch { /* ignore */ }
    document.documentElement.lang = code;
    applyTranslations();
  }
  document.dispatchEvent(new CustomEvent('i18n:change', { detail: { language: code } }));
}
