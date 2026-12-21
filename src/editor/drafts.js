// Keeps the work in the browser (IndexedDB), photos included, so closing the tab or a
// crash never loses it. `key`: 'stranica' is everything that is being changed; 'povijest/<time>' is a
// file that was made with "Završi".

const DB_NAME = 'steamfanzin-urednik';
const STORE = 'drafts';

function open() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function run(mode, action) {
  const db = await open();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, mode);
    const request = action(tx.objectStore(STORE));
    tx.oncomplete = () => { db.close(); resolve(request?.result); };
    tx.onerror = tx.onabort = () => { db.close(); reject(tx.error); };
  });
}

export const loadDraft = (key) => run('readonly', (store) => store.get(key)).catch(() => null);
export const saveDraft = (draft, key) => run('readwrite', (store) => store.put(draft, key)).catch(() => {});

const HISTORY = 'povijest/';
const keyOf = ({ at }) => HISTORY + at;

/** entry: { at: time, name, blob, parts: [[file, title]] }. These fail if the browser can't do it. */
export const saveFinished = (entry) => run('readwrite', (store) => store.put(entry, keyOf(entry)));
export const removeFinished = (entry) => run('readwrite', (store) => store.delete(keyOf(entry)));
/** The draft goes into the history: both or neither. */
export const finishDraft = (key, entry) => run('readwrite', (store) => { store.put(entry, keyOf(entry)); return store.delete(key); });
/** The last one first. */
export const loadHistory = async () => {
  const entries = await run('readonly', (store) => store.getAll(IDBKeyRange.bound(HISTORY, `${HISTORY}\uffff`))).catch(() => null);
  return (entries ?? []).sort((a, b) => b.at - a.at);
};
