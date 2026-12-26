import { h, leave } from './dom.js';

const open = [];

export const sheetIsOpen = () => open.length > 0;

function following(index, step, count) {
  if (index >= 0) return (index + step + count) % count;
  return step > 0 ? 0 : count - 1;
}

function onKey(event) {
  if (event.key !== 'Escape' && event.key !== 'Tab') return;
  const { sheet, close } = open.at(-1);
  event.preventDefault();
  event.stopPropagation();
  if (event.key === 'Escape') {
    close(false);
    return;
  }
  const buttons = [...sheet.querySelectorAll('button:not([disabled])')];
  const index = buttons.indexOf(document.activeElement);
  buttons[following(index, event.shiftKey ? -1 : 1, buttons.length)]?.focus();
}

/**
 * Lays a sheet over the dimmed page. What lies `behind` is inert until it closes, and only the
 * sheet on top hears the keyboard. Escape and the dimmed page close it with false.
 */
export function openSheet({ look, titleId, title, content, first, behind, into, focusBack }) {
  const opener = document.activeElement;
  const goesBack = focusBack || opener?.matches(':focus-visible');
  const asleep = behind.filter(Boolean).map(node => ({ node, before: node.inert }));
  const dim = h('div.daemper', { onclick: () => close(false) });
  const sheet = h(
    `div.ark${look ?? ''}`,
    { role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': titleId },
    h(`h2#${titleId}`, title),
    content,
  );
  const entry = { sheet, close };
  let answer = null;
  const closed = new Promise(resolve => {
    answer = resolve;
  });

  function close(result) {
    if (!open.includes(entry)) return;
    open.splice(open.indexOf(entry), 1);
    if (open.length === 0) window.removeEventListener('keydown', onKey, true);
    for (const { node, before } of asleep) node.inert = before;
    leave(dim);
    leave(sheet, 'ark-vaek');
    dim.remove();
    sheet.remove();
    if (goesBack && opener.isConnected) opener.focus({ preventScroll: true });
    answer(result);
  }

  for (const { node } of asleep) node.inert = true;
  (into ?? document.body).append(dim, sheet);
  if (open.length === 0) window.addEventListener('keydown', onKey, true);
  open.push(entry);
  first.focus();
  return { close, closed };
}
