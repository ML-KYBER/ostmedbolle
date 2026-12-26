import { giveFocus, openedByKeyboard } from '../../assets/js/core/quiet-focus.js';
import { PAGE } from '../game/lines.js';
import { calm, el } from './dom.js';

const LEAVE = 200;

let current = null;
let count = 0;

export const cardOpen = () => Boolean(current);

export function openCard({ title, className = '', build, onClose }) {
  current?.close(true);
  const opener = document.activeElement;
  const byKeyboard = openedByKeyboard(opener);
  const titleId = `hav-kort-${++count}`;
  let done = false;

  const body = el('div', { class: 'blad-krop' });
  const shut = el(
    'button',
    { type: 'button', class: 'blad-luk', 'aria-label': PAGE.close },
    '\u00d7',
  );
  const heading = el('h2', { id: titleId, class: 'blad-titel', tabindex: '-1' }, title);
  const sheet = el(
    'div',
    { class: 'blad-ark' },
    el('header', { class: 'blad-top' }, heading, shut),
    body,
  );
  const dialog = el(
    'dialog',
    { class: `blad ${className}`.trim(), 'aria-labelledby': titleId },
    sheet,
  );

  const finish = () => {
    dialog.close();
    dialog.remove();
    if (current === api) current = null;
    if (!current) {
      document.documentElement.classList.remove('blad-aaben');
      if (opener?.isConnected && opener !== document.body) giveFocus(opener, byKeyboard);
    }
  };

  const close = now => {
    if (done) return;
    done = true;
    onClose?.();
    if (current === api) current = null;
    if (now === true || calm()) return finish();
    dialog.classList.add('ud');
    dialog.inert = true;
    setTimeout(finish, LEAVE);
  };

  const api = { close, dialog, body };
  let pressedOutside = false;

  shut.addEventListener('click', () => close());
  dialog.addEventListener('pointerdown', event => (pressedOutside = event.target === dialog));
  dialog.addEventListener('click', event => {
    if (pressedOutside && event.target === dialog) close();
  });
  dialog.addEventListener('cancel', event => {
    event.preventDefault();
    close();
  });
  dialog.addEventListener('keydown', event => {
    if (event.key === 'Escape') {
      event.preventDefault();
      close();
    }
    event.stopPropagation();
  });
  dialog.addEventListener('close', () => close(true));

  current = api;
  build(body, close);
  document.documentElement.classList.add('blad-aaben');
  document.body.append(dialog);
  dialog.showModal();
  heading.focus({ preventScroll: true });
  return api;
}
