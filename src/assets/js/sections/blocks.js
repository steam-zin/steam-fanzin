// Sections, each shown in the look named in its "template": the page "O projektu" (sadrzaj/o-projektu.json),
// "Ukratko o projektu" on the home page and the text of a news (vijest.md). A new look needs its template here, its
// style in pages.css (components.css, if it is also on the home page), its fields
// in src/editor/sekcije.js and what must be filled in in lib/content.js.

import { localize, t } from '../lib/i18n.js';
import { escapeHtml, partStyle } from '../lib/format.js';
import { plainText, renderMarkdown, richText, stripMarkdown } from '../lib/markdown.js';
import { openLightbox } from '../lib/lightbox.js';
import { siteUrl } from '../lib/paths.js';
import { addButton, edit, isEditing, listItem, longTextOf, textOf } from '../lib/edit.js';

/** These can have bold and italic words (isRich in src/editor/polja.js). */
const RICH = ['text', 'bio', 'quote', 'caption'];

/** An element with a text: `key` of `owner`. An empty one is only in the editor, where it can be filled in. */
function part(tag, owner, key, className = '') {
  const value = owner[key];
  const text = typeof value === 'string' ? value : textOf(value, localize);
  return text || isEditing() ? `<${tag}${className && ` class="${className}"`}${edit([owner, key])}>${(RICH.includes(key) ? richText : escapeHtml)(text)}</${tag}>` : '';
}

function prose(section) {
  const { text, faded } = longTextOf(section.text, localize);
  if (!text && !isEditing()) return '';
  return `<div class="prose${faded}"${edit([section, 'text'])}>${renderMarkdown(text, { keepSource: isEditing() })}</div>`;
}

/** A section can be without a title: then the editor offers to add one. */
function heading(section) {
  if (!section.title) return addButton([section, 'title']);
  const text = textOf(section.title, localize);
  return text || isEditing() ? `<h2 class="section-title"${listItem(section, 'title')}${edit([section, 'title'])}>${escapeHtml(text)}</h2>` : '';
}

/**
 * How wide a photo in a section can be made in the editor, by dragging its corner (photoSize): in % of the width
 * of the section, [smallest, largest]. It is never higher than TALLEST_PHOTO px, as a photo of its own size (pages.css).
 */
export const PHOTO_SIZES = { photo: [20, 100], 'photo-left': [20, 60], 'photo-right': [20, 60] };
export const TALLEST_PHOTO = 760;

const picture = (path) => `src="${escapeHtml(siteUrl(path))}"`;
const list = (tag, section, key, item, className) => `
      <${tag} class="${className}">${(section[key] ?? []).map(item).join('')}
      </${tag}>
      ${addButton([section, key])}`;

/** Whole, in its own shape. */
function photo(section) {
  if (!section.photo) return isEditing() ? `<div class="block__photo block__photo--empty">${addButton([section, 'photo'])}</div>` : '';
  return `<figure class="block__photo"${listItem(section, 'photo')}>
        <img${edit([section, 'photo'])} ${picture(section.photo)} alt="${escapeHtml(plainText(localize(section.caption)))}">
        ${part('figcaption', section, 'caption')}
      </figure>`;
}

const withPhoto = (title, section, text) => [photo(section), `
      <div class="block__text">${title}${text}</div>`];

/** name in JSON → what is in the section */
const TEMPLATES = {
  'photo-right': (title, section, text) => withPhoto(title, section, text).reverse().join(''),
  'photo-left': (title, section, text) => withPhoto(title, section, text).join(''),
  photo: (title, section) => title + photo(section),
  text: (title, section, text) => title + text,

  cards: (title, section) => title + list('ul', section, 'cards', (card) => `
        <li class="card"${listItem(card)}>${part('h3', card, 'title')}${part('p', card, 'text')}</li>`, 'block__grid cards'),

  steps: (title, section) => title + list('ol', section, 'steps', (step, i) => `
        <li class="step"${listItem(step)}><span class="step__number" aria-hidden="true">${i + 1}</span>${part('h3', step, 'title')}${part('p', step, 'text')}</li>`, 'block__grid steps'),

  goals: (title, section) => title + list('ul', section, 'goals', (goal) => `
        <li class="goal"${listItem(goal)}>${part('h3', goal, 'title')}${part('p', goal, 'text')}</li>`, 'goals'),

  people: (title, section) => title + list('ul', section, 'people', (person) => `
        <li class="person"${listItem(person)}>
          <div class="person__head">
            ${person.photo ? `<span class="person__photo"${listItem(person, 'photo')}><img${edit([person, 'photo'])} ${picture(person.photo)}${partStyle(person.photoPart)} alt=""></span>` : addButton([person, 'photo'])}
            <div>${part('h3', person, 'name')}${part('p', person, 'role')}</div>
          </div>
          ${part('p', person, 'bio', 'person__bio')}
        </li>`, 'block__grid people'),

  numbers: (title, section) => title + list('ul', section, 'numbers', (item) => `
        <li${listItem(item)}>${part('strong', item, 'number')}${part('span', item, 'label')}</li>`, 'numbers'),

  gallery: (title, section) => `${title}
      <div class="gallery photos" data-gallery>${(section.photos ?? []).map((path, i) => `
        <button type="button"${listItem(section.photos, i)}${edit([section.photos, String(i)])} data-index="${i}" aria-label="${escapeHtml(t('article.openPhoto'))} ${i + 1}"><img ${picture(path)} alt="" loading="lazy"></button>`).join('')}
      </div>
      ${addButton([section, 'photos'])}`,

  quote: (_, section) => `
      <figure class="quote">
        <blockquote>${part('p', section, 'quote')}</blockquote>
        <figcaption>${part('strong', section, 'author')}${part('span', section, 'source')}</figcaption>
      </figure>`,
};

/** `kind`: the class of its place, "section" on "O projektu", "article__section" in a news, "brief" on the home page. */
export function sectionHtml(section, kind = 'section', { title = heading(section), text = prose(section) } = {}) {
  const size = PHOTO_SIZES[section.template] && section.photo && Number(section.photoSize);
  return `
  <section class="${kind} block block--${escapeHtml(section.template)}${size ? ' block--sized' : ''}"${size ? ` style="--photo-size: ${size}%"` : ''}${listItem(section)}>
    <div class="container">
      ${TEMPLATES[section.template]?.(title, section, text) ?? ''}
    </div>
  </section>`;
}

/** All their words in the language of the page, for the search and the reading time. */
export const wordsOf = (sections) => sections.flatMap((section) => ['title', 'text', 'caption', 'quote'].map((key) => stripMarkdown(localize(section[key])))).join(' ');

/** Click a gallery photo → full-screen viewer. */
export function bindGallery(root) {
  root.addEventListener('click', (event) => {
    const button = event.target.closest('[data-gallery] [data-index]');
    if (button) openLightbox([...button.parentElement.querySelectorAll('img')].map((img) => ({ src: img.src })), Number(button.dataset.index));
  });
}
