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

export const FILE_LIMIT = 25 * 1024 * 1024;   // largest file GitHub accepts through the web page

export const formatSize = (bytes) => (bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1048576).toFixed(1).replace('.', ',')} MB`);

/** "Prezentacija Dan otvorenih vrata.PPTX" → "prezentacija-dan-otvorenih-vrata.pptx" */
export function safeFileName(original) {
  const dot = original.lastIndexOf('.');
  const ext = dot > 0 ? original.slice(dot + 1).toLowerCase().replace(/[^a-z0-9]/g, '') : '';
  const base = slugify(dot > 0 ? original.slice(0, dot) : original, 50) || 'dokument';
  return ext ? `${base}.${ext}` : base;
}

/**
 * Resize and re-encode a picture in the browser, so phone photos stay small.
 * Returns { blob, width, height }. JPEG has no transparency: it gets a white background.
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
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, type, quality));
  return { blob, width: canvas.width, height: canvas.height };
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
