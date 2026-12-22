// Small helpers of the editor.

import { signHtml } from '../assets/js/lib/dom.js';
import { slugify } from '../assets/js/lib/news-file.js';
import { tr } from './jezik.js';

export const $ = (selector, root = document) => root.querySelector(selector);
export const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

/** 'up', 'down', 'left', 'right', 'edit', 'part' or 'close' */
export function sign(name) {
  const box = document.createElement('span');
  box.innerHTML = signHtml(name);
  const svg = box.firstElementChild;
  svg.dataset.sign = name;
  return svg;
}

/** The drawings of a computer and of a phone. */
export const DEVICES = {
  desktop: '<rect x="3" y="4" width="18" height="12" rx="1.5"/><path d="M8 20h8M12 16v4"/>',
  mobile: '<rect x="7" y="3" width="10" height="18" rx="2"/><path d="M11 18h2"/>',
};

export const FILE_LIMIT = 25 * 1024 * 1024;   // largest file GitHub accepts through the web page

export const formatSize = (bytes) => (bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1048576).toFixed(1).replace('.', ',')} MB`);

/** "Prezentacija Dan otvorenih vrata.PPTX" → "prezentacija-dan-otvorenih-vrata-k3f9q2xa7b.pptx" */
export function safeFileName(original, code) {
  const dot = original.lastIndexOf('.');
  const ext = dot > 0 ? original.slice(dot + 1).toLowerCase().replace(/[^a-z0-9]/g, '') : '';
  const base = slugify(dot > 0 ? original.slice(0, dot) : original, 50) || 'dokument';
  return `${base}-${code}${ext && `.${ext}`}`;
}

/**
 * Ten characters (a–z, 0–9) made from the file itself, for its name: two different files never have the same ones,
 * whoever adds them and whatever they are called, and the same file has them always.
 */
export async function codeOf(file) {
  const bytes = crypto.subtle
    ? new Uint8Array(await crypto.subtle.digest('SHA-256', await file.arrayBuffer()))
    : crypto.getRandomValues(new Uint8Array(10));          // without https there is only chance
  return [...bytes.slice(0, 10)].map((n) => 'abcdefghijklmnopqrstuvwxyz0123456789'[n % 36]).join('');
}

/** How large a picture is. */
export async function sizeOfPicture(url) {
  const image = new Image();
  image.src = url;
  await image.decode();
  return { width: image.naturalWidth, height: image.naturalHeight };
}

export const fileName = (path) => path.split('/').pop();

/**
 * Resize and re-encode a picture in the browser, so phone photos stay small.
 * Returns { blob, width, height, isClear }. JPEG has no transparency: it gets a white background; `isClear`: another type that has some.
 */
export async function resizeImage(file, { maxSize, quality, type = 'image/jpeg' }) {
  if (!file.type.startsWith('image/')) throw new Error(tr('„{name}” nije fotografija.', { name: file.name }));
  let bitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    throw new Error(tr('Fotografiju „{name}” nije moguće otvoriti. Spremite je kao JPG ili PNG pa pokušajte ponovno.', { name: file.name }));
  }
  const scale = Math.min(1, maxSize / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const context = canvas.getContext('2d');
  if (type === 'image/jpeg') {
    context.fillStyle = '#fff';
    context.fillRect(0, 0, canvas.width, canvas.height);
  }
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close?.();
  const isClear = type !== 'image/jpeg' && context.getImageData(0, 0, canvas.width, canvas.height).data.some((value, i) => i % 4 === 3 && value < 255);
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, type, quality));
  return { blob, width: canvas.width, height: canvas.height, isClear };
}

/** Saves a file into the browser's Downloads folder, no questions asked. */
export function download({ name, blob }) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
}

/** Scales the preview to the space it has: at least 1280 px wide for a computer, 390 px for a phone. */
export function fitPreview(stage, frame, device) {
  const onPhone = stage.clientWidth < 500;         // the editor itself is open on a phone
  const margin = device === 'mobile' && !onPhone ? 32 : 0;
  const frameWidth = device === 'desktop' ? Math.max(1280, stage.clientWidth) : onPhone ? stage.clientWidth : 390;
  const scale = Math.min(1, (stage.clientWidth - margin) / frameWidth);
  frame.style.width = `${frameWidth}px`;
  frame.style.height = `${(stage.clientHeight - margin) / scale}px`;
  frame.style.transform = `scale(${scale})`;
  stage.dataset.device = onPhone ? 'phone' : device;
}

// A file dropped outside the marked areas must not navigate away from the editor
window.addEventListener('dragover', (event) => event.preventDefault());
window.addEventListener('drop', (event) => event.preventDefault());
