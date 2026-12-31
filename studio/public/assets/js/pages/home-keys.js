import { h, icon } from '../core/dom.js';
import { notify } from '../core/shell.js';
import { state } from '../core/state.js';
import { confirmTeam } from '../keys/e2e-keys.js';
import { openGrantSheet } from '../keys/grant-sheet.js';
import { canUnlock, isAsking, lockMessage, lockReason } from '../keys/lock-reasons.js';
import { printBlock } from '../keys/print.js';
import { stepUp } from '../keys/step-up.js';
import { openRotationSheet } from '../security/rotation-sheet.js';

/** Keeps the button off while `run` works, so one press is one run. */
function pressed(run) {
  return async event => {
    const button = event.currentTarget;
    button.disabled = true;
    try {
      await run();
    } finally {
      button.disabled = false;
    }
  };
}

const headOf = title =>
  h('div.kort-hoved', h('h2', title), h('span.tag.jam', icon('laas', 's'), 'Låst'));

const QUESTION = {
  bekraeft:
    'Et medlem med adgang kan se holdets fingeraftryk under Sikkerhed. Er det præcis det samme som her?',
  aeldre:
    'Serveren er gået tilbage til en ældre nøgle, end denne enhed brugte sidst. Det må kun ske, når I selv har lagt en sikkerhedskopi tilbage. Har I det, og er fingeraftrykket det samme hos de andre?',
};

function confirmParts() {
  return [
    headOf('Er det holdets nøgle?'),
    h('p.sub', QUESTION[lockReason()]),
    printBlock(state.print),
    h(
      'div.knapper',
      h(
        'button.btn.papir',
        { type: 'button', onclick: pressed(() => confirmTeam(false)) },
        'Nej, det er noget andet',
      ),
      h(
        'button.btn.ost',
        { type: 'button', onclick: pressed(() => confirmTeam(true)) },
        'Ja, de er ens',
      ),
    ),
  ];
}

const lockedParts = () => [
  headOf('Telefonen er låst'),
  h('p.sub', lockMessage()),
  state.print ? printBlock(state.print) : null,
  canUnlock()
    ? h(
        'button.btn.fuld.ost',
        { type: 'button', onclick: pressed(() => stepUp('laas-op')) },
        icon('face'),
        'Lås op',
      )
    : null,
];

/** Says why the device is locked, and asks about the key when a new one has arrived. */
export function lockedCard() {
  const card = h('div.kort');
  let shown = null;
  const paint = () => {
    card.hidden = !state.locked;
    const now = `${state.locked} ${lockReason()} ${state.print}`;
    if (now === shown) return;
    shown = now;
    const parts = isAsking() ? confirmParts() : lockedParts();
    card.replaceChildren(...parts.filter(Boolean));
  };
  return { card, paint };
}

function grantRow(device) {
  const give = async () => {
    if (!(await openGrantSheet(device))) return;
    row.remove();
    notify(`${device.navn} har fået adgang`);
  };
  const row = h(
    'li',
    h(
      'div.rad',
      h('span.ikon.jam', icon('hold')),
      h(
        'span.tekst',
        h('span.navn', device.navn),
        h('span.sub', `${device.enhed ?? 'Ny enhed'} venter`),
      ),
      h('button.btn.lille.ost', { type: 'button', onclick: pressed(give) }, 'Giv adgang'),
    ),
  );
  return row;
}

export function grantsCard(waiting) {
  if (!waiting?.length) return null;
  return h(
    'div.kort',
    h('div.kort-hoved', h('h2', 'Giv adgang'), h('span.tag.jam', icon('laas', 's'), 'Ny enhed')),
    h('ul.raekker', waiting.map(grantRow)),
  );
}

export function exposedCard(isExposed) {
  if (!isExposed) return null;
  const change = async () => {
    if (await openRotationSheet()) card.remove();
  };
  const card = h(
    'div.kort.advarsel',
    h('div.kort-hoved', h('h2', 'Skift holdets nøgle')),
    h('p.sub', 'En enhed, der havde holdets nøgle, er fjernet. Den kan have en kopi af nøglen.'),
    h(
      'button.btn.fuld.ost',
      { type: 'button', onclick: pressed(change) },
      icon('face'),
      'Skift nøglen',
    ),
  );
  return card;
}
