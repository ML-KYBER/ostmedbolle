import { h, byId, leave } from './dom.js';

const SHEET_PARTS = ['indhold', 'handling'];

let openSheet = null;

function sheetConfig(action) {
  if (typeof action === 'string') return { label: action };
  if (typeof action === 'function') return { run: action };
  return action ?? {};
}

function following(index, step, count) {
  if (index >= 0) return (index + step + count) % count;
  return step > 0 ? 0 : count - 1;
}

export function sheetIsOpen() {
  return openSheet !== null;
}

export function confirmSheet({ title, text, action }) {
  openSheet?.(false);
  return new Promise(resolve => {
    const config = sheetConfig(action);
    const opener = document.activeElement;
    const byKeyboard = opener?.matches(':focus-visible');
    const message = h('p.besked', { role: 'alert', hidden: true });
    const cancel = h(
      'button.btn.papir',
      { type: 'button', onclick: () => close(false) },
      'Annuller',
    );
    const confirm = h(
      'button.btn.fare',
      {
        type: 'button',
        onclick: async () => {
          if (!config.run) return close(true);
          confirm.disabled = true;
          try {
            await config.run();
            close(true);
          } catch {
            confirm.disabled = false;
            message.hidden = false;
            message.textContent = 'Det lykkedes ikke. Prøv igen.';
          }
        },
      },
      config.label ?? 'Bekræft',
    );
    const dim = h('div.daemper', { onclick: () => close(false) });
    const sheet = h(
      'div.ark',
      { role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'ark-titel' },
      h('h2#ark-titel', title),
      text ? h('p.sub', text) : null,
      message,
      h('div.knapper', cancel, confirm),
    );
    const guarded = [
      ...SHEET_PARTS.map(byId),
      byId('app').querySelector('.side'),
      byId('app').querySelector('.faner'),
    ];
    const onSheetKey = event => {
      if (event.key === 'Escape') {
        event.preventDefault();
        close(false);
      } else if (event.key === 'Tab') {
        event.preventDefault();
        const items = [...sheet.querySelectorAll('button:not([disabled])')];
        const index = items.indexOf(document.activeElement);
        const step = event.shiftKey ? -1 : 1;
        items[following(index, step, items.length)].focus();
      }
    };
    function close(result) {
      document.removeEventListener('keydown', onSheetKey, true);
      for (const part of guarded) part?.removeAttribute('inert');
      leave(dim);
      leave(sheet, 'ark-vaek');
      dim.remove();
      sheet.remove();
      openSheet = null;
      if (byKeyboard && opener.isConnected) opener.focus({ preventScroll: true });
      resolve(result);
    }
    openSheet = close;
    for (const part of guarded) part?.setAttribute('inert', '');
    byId('app').append(dim, sheet);
    document.addEventListener('keydown', onSheetKey, true);
    cancel.focus();
  });
}
