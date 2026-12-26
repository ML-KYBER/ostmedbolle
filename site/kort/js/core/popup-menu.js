import { reducedMotion } from './helpers.js';

const MARGIN = 12;

export const createPopupMenu = (button, menu) => {
  let keyboardUse = false;
  let closeTimer = 0;

  const isOpen = () => button.getAttribute('aria-expanded') === 'true';

  const open = fromKeyboard => {
    clearTimeout(closeTimer);
    keyboardUse = fromKeyboard;
    menu.hidden = false;
    const box = button.getBoundingClientRect();
    const highest = Math.max(MARGIN, innerHeight - menu.offsetHeight - MARGIN);
    menu.style.setProperty('--hop-x', `${box.left + box.width / 2}px`);
    menu.style.setProperty('--hop-y', `${Math.min(innerHeight - box.top + MARGIN, highest)}px`);
    button.setAttribute('aria-expanded', 'true');
    requestAnimationFrame(() => menu.classList.add('ind'));
    if (!fromKeyboard) return;
    const chosen = menu.querySelector('[aria-pressed="true"]');
    (chosen ?? menu.querySelector('button:not([hidden])')).focus({ preventScroll: true });
  };

  const close = () => {
    if (!isOpen()) return;
    button.setAttribute('aria-expanded', 'false');
    menu.classList.remove('ind');
    if (menu.contains(document.activeElement)) {
      if (keyboardUse) button.focus({ preventScroll: true });
      else document.activeElement.blur();
    } else if (!keyboardUse && document.activeElement === button) button.blur();
    if (reducedMotion.matches) menu.hidden = true;
    else closeTimer = setTimeout(() => (menu.hidden = true), 220);
  };

  menu.hidden = true;
  document.body.append(menu);
  button.addEventListener('click', e => (isOpen() ? close() : open(e.detail === 0)));
  addEventListener(
    'pointerdown',
    e => {
      if (isOpen() && !menu.contains(e.target) && !button.contains(e.target)) close();
    },
    true,
  );
  addEventListener(
    'keydown',
    e => {
      if (!isOpen()) return;
      if (e.key === 'Tab') keyboardUse = true;
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      close();
    },
    true,
  );
  addEventListener('resize', close);
  return { close };
};
