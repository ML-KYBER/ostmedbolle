import { h, byId } from './dom.js';
import { openSheet } from './sheet.js';

let asking = false;

export function sheetIsOpen() {
  return asking;
}

/** Asks before something is taken away. It stays open with a message when `run` fails. */
export function confirmSheet({ title, text, label, run }) {
  const message = h('p.besked', { role: 'alert', hidden: true });
  const cancel = h('button.btn.papir', { type: 'button', onclick: () => close(false) }, 'Annuller');
  const confirm = h(
    'button.btn.fare',
    {
      type: 'button',
      onclick: async () => {
        confirm.disabled = true;
        try {
          await run();
          close(true);
        } catch {
          confirm.disabled = false;
          message.hidden = false;
          message.textContent = 'Det lykkedes ikke. Prøv igen.';
        }
      },
    },
    label,
  );
  const app = byId('app');
  const { close, closed } = openSheet({
    titleId: 'ark-titel',
    title,
    content: [h('p.sub', text), message, h('div.knapper', cancel, confirm)],
    first: cancel,
    behind: [
      byId('indhold'),
      byId('handling'),
      app.querySelector('.side'),
      app.querySelector('.faner'),
    ],
    into: app,
  });
  asking = true;
  return closed.finally(() => {
    asking = false;
  });
}
