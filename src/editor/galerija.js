// The gallery: where a picture is chosen, from those that are already on the site or from the computer.
// It is a window over everything, so the card or the text under it stays as it was.

import { DEVICES, fileName, sign } from './common.js';
import { tr } from './jezik.js';
import { h, pick } from './obrazac.js';

/**
 * `pictures`: [{ path, url }] in the order they are offered; `current`: the path of the one that is there now.
 * → what was chosen: files from the computer and paths of the pictures from the site, or [] when it was closed.
 */
export function choosePictures(pictures, { multiple = false, current } = {}) {
  return new Promise((resolve) => {
    const chosen = new Set();
    const finish = (list) => { resolve(list); dialog.close(); };
    /** Files are added at once, together with what was already marked. */
    const addFiles = (files) => { if (files.length) finish([...chosen, ...(multiple ? files : files.slice(0, 1))]); };

    const done = multiple && h('button', { type: 'button', class: 'btn btn--primary', disabled: true, onclick: () => finish([...chosen]) }, tr('Dodaj'));
    const choose = (path, tile) => {
      if (!multiple) { finish([path]); return; }
      if (!chosen.delete(path)) chosen.add(path);
      tile.setAttribute('aria-pressed', String(chosen.has(path)));
      done.disabled = !chosen.size;
      done.textContent = tr('Dodaj') + (chosen.size ? ` (${chosen.size})` : '');
    };

    const tiles = pictures.map(({ path, url }, i) => {
      const tile = h('button', {
        type: 'button', class: 'gallery__tile', 'aria-label': `${tr('Slika')} ${i + 1}`, 'aria-pressed': multiple ? 'false' : !!current && fileName(path) === fileName(current) && 'true', onclick: () => choose(path, tile),
      }, h('img', { src: url, alt: '', loading: 'lazy', decoding: 'async', onerror: () => tile.remove() }));
      return tile;
    });
    // The first tile is for a new picture, from the computer or the phone this is open on
    const onPhone = matchMedia('(pointer: coarse)').matches;
    const add = h('button', { type: 'button', class: 'gallery__tile gallery__new', onclick: async () => addFiles(await pick('image/*', multiple)) }, tr(onPhone ? 'S mobitela' : 'S računala'));
    add.insertAdjacentHTML('afterbegin', `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${DEVICES[onPhone ? 'mobile' : 'desktop']}</svg>`);
    const grid = h('div', { class: 'gallery__tiles' }, add, tiles);
    const dialog = h('dialog', {
      class: 'gallery', tabindex: '-1', 'aria-label': tr(multiple ? 'Dodaj slike' : 'Odaberi sliku'),
      onclose: () => { dialog.remove(); resolve([]); },
      onclick: (event) => { if (event.target === dialog) dialog.close(); },            // beside the window
      // What is under the gallery doesn't hear its clicks and keys: it would close, or undo a change
      onmousedown: (event) => event.stopPropagation(),
      onkeydown: (event) => event.stopPropagation(),
      ondragover: () => dialog.classList.add('is-over'),
      ondragleave: (event) => { if (!dialog.contains(event.relatedTarget)) dialog.classList.remove('is-over'); },
      ondrop: (event) => { dialog.classList.remove('is-over'); addFiles([...event.dataTransfer.files]); },
    }, h('div', { class: 'gallery__box' },
      h('header', { class: 'pop__head' }, h('h2', {}, tr(multiple ? 'Dodaj slike' : 'Odaberi sliku')),
        h('button', { type: 'button', class: 'pop__close', 'aria-label': tr('Zatvori'), onclick: () => dialog.close() }, sign('close'))),
      grid,
      done && h('footer', { class: 'gallery__foot' }, done)));
    document.body.append(dialog);
    dialog.showModal();
    grid.style.setProperty('--bar', `${grid.offsetWidth - grid.clientWidth}px`);      // the scrollbar: the sides stay even
    dialog.focus();                            // not its first button
  });
}
