// When the editor cannot start, says so instead of leaving an empty page. The reason is in the
// console: it helps only the person who maintains the site. Not a module, so it works even when
// the modules don't. editor.js sets data-ready on <html> when the page is there.

(() => {
  window.editorFailed = () => {
    if (document.querySelector('.editor-failed')) return;
    console.error('The editor has not started. Does the server send /data/content.json and the modules? (node scripts/dev.mjs)');
    document.body.insertAdjacentHTML('beforeend', `<div class="editor-failed" role="alert"><h1>Editor se nije učitao</h1><p>${location.protocol === 'file:' ? 'Otvorite ga na adresi stranice, a ne iz mape na računalu.' : 'Osvježite stranicu.'}</p>${location.protocol === 'file:' ? '' : '<button class="btn btn--primary" type="button" onclick="location.reload()">Osvježi</button>'}</div>`);
  };
  addEventListener('load', () => {
    if (location.protocol === 'file:') editorFailed();
    else setTimeout(() => { if (!('ready' in document.documentElement.dataset)) editorFailed(); }, 20_000);
  });
  // A file that did not arrive
  addEventListener('error', (event) => { if (event.target instanceof HTMLScriptElement) document.body ? editorFailed() : addEventListener('load', editorFailed); }, true);
})();
