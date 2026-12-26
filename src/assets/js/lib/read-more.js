// "Pročitaj više" on a card of a news: the card grows over what is under it, and the others stay as high as they are.
//
// The text gets higher and the space under the card (margin-bottom) smaller by the same amount, at the same time, so
// for the grid the card is always equally high. Where the cards are one under another there is nothing beside it:
// there it moves the next ones down, like a long message.

const TIME = { duration: 320, easing: 'cubic-bezier(.3, 0, .2, 1)' };
const isStill = matchMedia('(prefers-reduced-motion: reduce)');

const heightOf = (element) => element.getBoundingClientRect().height;
const isBeside = (card) => getComputedStyle(card.parentElement).gridTemplateColumns.split(' ').length > 1;

/** Opens or closes the card, as a movement from how it is now. */
function move(card, isOpening) {
  const text = card.querySelector('.news-card__lead');
  const from = { height: heightOf(text), margin: getComputedStyle(card).marginBottom, isOver: card.classList.contains('is-over') };       // also in the middle of a movement
  for (const element of [text, card]) for (const animation of element.getAnimations()) animation.cancel();
  card.style.marginBottom = '';
  card.classList.remove('is-open', 'is-over');
  const closed = heightOf(card);
  let margin = '0px';
  if (isOpening) {
    card.classList.add('is-open');
    if (isBeside(card)) {
      card.classList.add('is-over');
      margin = `${Math.min(0, closed - heightOf(card))}px`;
    }
    card.style.marginBottom = margin;
  }
  const height = heightOf(text);
  if (isStill.matches) return Promise.resolve();

  card.classList.add('is-open', 'is-moving');              // while it closes, the whole text is still there
  if (from.isOver) card.classList.add('is-over');
  card.animate({ marginBottom: [from.margin, margin] }, TIME);
  const movement = text.animate({ height: [`${from.height}px`, `${height}px`] }, TIME);
  return movement.finished.then(() => {
    card.classList.remove('is-moving');
    if (!isOpening) card.classList.remove('is-open', 'is-over');
  }, () => {});                                            // another movement has begun
}

/** The cards inside `root`; they can be drawn again at any time. */
export function bindReadMore(root) {
  const opened = () => [...root.querySelectorAll('.news-card.is-open')];
  const focus = (card, name) => card.querySelector(`[data-read="${name}"]`)?.focus({ preventScroll: true });
  const close = async (card) => {
    const hasFocus = card.querySelector('.news-card__lead').contains(document.activeElement);
    await move(card, false);
    if (hasFocus && !card.classList.contains('is-open')) focus(card, 'more');
  };

  root.addEventListener('click', (event) => {
    const button = event.target.closest('[data-read]');
    if (!button) return;
    const card = button.closest('.news-card');
    if (button.dataset.read === 'more') {
      move(card, true);
      focus(card, 'less');
    } else {
      // On a phone the beginning of a long text is far above
      if (card.getBoundingClientRect().top < 0) card.scrollIntoView({ block: 'start', behavior: isStill.matches ? 'auto' : 'smooth' });
      close(card);
    }
  });

  // One that is over the others goes away like a window: with a click elsewhere or Escape
  const closeOver = (except) => { for (const card of opened()) if (card !== except && card.matches('.is-over:not(.is-moving)')) close(card); };
  document.addEventListener('pointerdown', (event) => closeOver(event.target.closest?.('.news-card')));
  document.addEventListener('keydown', (event) => { if (event.key === 'Escape') closeOver(); });

  let width = innerWidth;
  addEventListener('resize', () => {
    if (innerWidth === width) return;                      // a phone hides its address bar
    width = innerWidth;
    for (const card of opened()) { card.classList.remove('is-open', 'is-over'); card.style.marginBottom = ''; }
  });
}
