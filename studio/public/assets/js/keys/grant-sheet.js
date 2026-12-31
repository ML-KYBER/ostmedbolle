import { byId, h, icon } from '../core/dom.js';
import { openSheet } from '../core/sheet.js';
import { pinnedKeys } from './e2e-keys.js';
import { grant } from './grant.js';
import { printBlock } from './print.js';

const FAILED = {
  afbrudt: 'Face ID blev ikke bekræftet. Prøv igen.',
  aftryk: 'Enheden har fået nye nøgler. Luk, og begynd forfra.',
  mangler: 'Enheden venter ikke længere. Luk, og se igen på Hjem.',
};

/** Two members compare the print of the waiting device before it gets the team's key. */
export function openGrantSheet(device) {
  const message = h('p.besked', { role: 'alert', hidden: true });
  const steps = h('div.stak');
  const refuse = h(
    'button.btn.papir',
    { type: 'button', onclick: () => close(false) },
    'Nej, det er noget andet',
  );
  const done = h('button.btn', { type: 'button', onclick: () => close(true) }, 'Færdig');

  const given = () => {
    steps.replaceChildren(
      h(
        'p.sub',
        `${device.navn} har fået adgang. Når ${device.navn} låser op, skal der stå præcis det her:`,
      ),
      printBlock(pinnedKeys()?.aftryk ?? ''),
      h('div.knapper', done),
    );
    done.focus();
  };
  const accept = h(
    'button.btn',
    {
      type: 'button',
      onclick: async () => {
        accept.disabled = true;
        message.hidden = true;
        try {
          await grant(device);
          given();
        } catch (error) {
          message.textContent = FAILED[error?.message] ?? 'Det lykkedes ikke. Prøv igen.';
          message.hidden = false;
        } finally {
          accept.disabled = false;
        }
      },
    },
    icon('face'),
    'Ja, de er ens',
  );
  steps.append(
    h(
      'p.sub',
      `Bed ${device.navn} om at låse Studio op på den nye enhed. Der skal stå præcis det samme som her.`,
    ),
    printBlock(device.print),
    message,
    h('div.knapper', refuse, accept),
  );
  const { close, closed } = openSheet({
    titleId: 'adgang-titel',
    title: 'Passer fingeraftrykket?',
    content: steps,
    first: refuse,
    behind: [byId('app')],
    focusBack: true,
  });
  return closed;
}
