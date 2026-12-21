// The one button of the editor. It can be dragged anywhere; its place is remembered.

const KEY = 'steamfanzin:editor-gumb';
const MARGIN = 12;

/** click(): pressed without dragging; moved(): it is in another place. */
export function createButton(button, { click, moved }) {
  // As a part of the free space (0–1), so it stays in its corner when the window changes
  let place = { x: 1, y: 1 };
  try { place = { ...place, ...JSON.parse(localStorage.getItem(KEY)) }; } catch { /* storage blocked */ }

  const free = () => ({ x: innerWidth - button.offsetWidth - 2 * MARGIN, y: innerHeight - button.offsetHeight - 2 * MARGIN });
  const between = (value) => Math.min(1, Math.max(0, value || 0));
  function draw() {
    const { x, y } = free();
    button.style.left = `${MARGIN + between(place.x) * x}px`;
    button.style.top = `${MARGIN + between(place.y) * y}px`;
    moved();
  }

  let drag = null;
  button.addEventListener('pointerdown', (event) => {
    if (event.button !== 0) return;
    const box = button.getBoundingClientRect();
    drag = { x: event.clientX, y: event.clientY, left: box.left, top: box.top, on: false };
    button.setPointerCapture(event.pointerId);
  });
  button.addEventListener('pointermove', (event) => {
    if (!drag) return;
    const [dx, dy] = [event.clientX - drag.x, event.clientY - drag.y];
    if (!drag.on && Math.hypot(dx, dy) < 5) return;
    drag.on = true;
    button.classList.add('is-dragging');
    const { x, y } = free();
    place = { x: between((drag.left + dx - MARGIN) / x), y: between((drag.top + dy - MARGIN) / y) };
    draw();
  });
  const stop = () => {
    if (!drag?.on) { drag = null; return; }
    button.classList.remove('is-dragging');
    try { localStorage.setItem(KEY, JSON.stringify(place)); } catch { /* storage blocked */ }
    setTimeout(() => { drag = null; });          // the click that ends the dragging
  };
  button.addEventListener('pointerup', stop);
  button.addEventListener('pointercancel', stop);
  button.addEventListener('click', () => { if (!drag?.on) click(); });
  addEventListener('resize', draw);
  draw();
}
