import { byId, h, icon } from '../core/dom.js';
import { openSheet } from '../core/sheet.js';
import { pinnedKeys } from '../keys/e2e-keys.js';
import { printBlock } from '../keys/print.js';
import { rotateTeamKey } from '../keys/team-rotation.js';

const FAILED = {
  flytning:
    'Nøglen er skiftet, men ikke alt er flyttet over på den endnu. Det fortsætter, næste gang du låser op.',
  optaget: 'Det sidste skift er ikke færdigt endnu. Lås Studio op igen, og prøv bagefter.',
};

/** Changes the team's key. It closes with true when there is a new one. */
export function openRotationSheet() {
  let isChanged = false;
  const message = h('p.besked', { role: 'alert', hidden: true });
  const steps = h('div.stak');
  const cancel = h(
    'button.btn.papir',
    { type: 'button', onclick: () => close(isChanged) },
    'Annuller',
  );
  const done = h('button.btn', { type: 'button', onclick: () => close(true) }, 'Færdig');
  const say = text => {
    message.textContent = text;
    message.hidden = false;
  };

  const changed = () => {
    steps.replaceChildren(
      h('p.sub', 'Nøglen er skiftet. Det her er holdets nye fingeraftryk:'),
      printBlock(pinnedKeys()?.aftryk ?? ''),
      h('p.sub', 'Giv de andre enheder adgang på Hjem, og udgiv kortet igen.'),
      h('div.knapper', done),
    );
    done.focus();
  };
  const go = h(
    'button.btn',
    {
      type: 'button',
      onclick: async () => {
        go.disabled = true;
        say('Skifter nøglen. Hold Studio åben.');
        try {
          isChanged = await rotateTeamKey();
          if (isChanged) changed();
          else say('Face ID blev ikke bekræftet. Nøglen er den samme som før.');
        } catch (error) {
          isChanged = error?.message === 'flytning';
          say(FAILED[error?.message] ?? 'Det lykkedes ikke. Prøv igen.');
        } finally {
          go.disabled = false;
        }
      },
    },
    icon('face'),
    'Skift nøglen',
  );
  steps.append(
    h(
      'p.sub',
      'Kladder, private noter og statistik bliver låst med en ny nøgle. Alle andre enheder skal have adgang igen, og I sammenligner fingeraftryk, når de får den. Udgiv kortet bagefter.',
    ),
    message,
    h('div.knapper', cancel, go),
  );
  const { close, closed } = openSheet({
    titleId: 'skift-titel',
    title: 'Skift holdets nøgle',
    content: steps,
    first: cancel,
    behind: [byId('app')],
    focusBack: true,
  });
  return closed;
}
