import { reducedMotion } from '../core/config.js';

const EASE = 'cubic-bezier(.22,1,.36,1)';

export function createCardViews(panel, card, list, listHeadingId) {
  const views = new Map();
  let current = null;
  let origin = null;

  const swap = (name, on) => {
    const before = card.offsetHeight;
    const { view, headingId, tag } = views.get(name);
    panel.classList.toggle(`paa-${tag}`, on);
    panel.classList.add(`fra-${tag}`);
    panel.setAttribute('aria-labelledby', on ? headingId : listHeadingId);
    card.scrollTop = 0;
    if (reducedMotion) return;
    const after = card.offsetHeight;
    if (Math.abs(after - before) > 0.5)
      card.animate(
        { height: [`${before}px`, `${after}px`], overflow: ['hidden', 'hidden'] },
        { duration: 550, easing: EASE },
      );
    (on ? view : list).animate(
      { opacity: [0, 1], translate: ['0 .6rem', '0 0'] },
      { duration: 400, delay: 120, easing: EASE, fill: 'backwards' },
    );
  };

  const reset = () => {
    for (const { tag } of views.values()) panel.classList.remove(`paa-${tag}`, `fra-${tag}`);
    panel.setAttribute('aria-labelledby', listHeadingId);
    current = null;
    origin = null;
  };

  const dropFocus = () => {
    if (panel.contains(document.activeElement)) document.activeElement.blur();
  };

  const open = (name, { from, byKeyboard, focus }) => {
    if (current) return;
    current = name;
    origin = from;
    swap(name, true);
    if (byKeyboard && focus) focus.focus({ preventScroll: true, focusVisible: true });
    else dropFocus();
  };

  const close = byKeyboard => {
    if (!current) return;
    const name = current;
    const from = origin;
    current = null;
    origin = null;
    swap(name, false);
    if (byKeyboard && from) from.focus({ preventScroll: true, focusVisible: true });
    else dropFocus();
  };

  panel.addEventListener(
    'cancel',
    event => {
      if (!current) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      close(document.activeElement?.matches(':focus-visible') === true);
    },
    true,
  );
  panel.addEventListener('close', reset);

  return {
    add: (name, view, headingId, tag = name) => views.set(name, { view, headingId, tag }),
    is: name => current === name,
    open,
    close,
    reset,
  };
}
