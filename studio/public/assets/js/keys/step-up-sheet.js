import { byId, h } from '../core/dom.js';
import { openSheet } from '../core/sheet.js';

const WAITING = 'Venter på Face ID.';
const PURPOSE = {
  'laas-op': 'Du låser kladder, private noter og statistik op.',
  ret: 'Du retter i det, holdet har skrevet.',
  adgang: 'Du giver en ny enhed holdets nøgle.',
  skift: 'Du skifter holdets nøgle.',
  udgiv: 'Du signerer kortet og udgiver det.',
  statistik: 'Du skifter nøglen til statistikken.',
};

export function openStepUpSheet(kind, attempt) {
  let controller = null;
  const note = h('p.besked', { role: 'status' });
  const cancel = h('button.btn.papir', { type: 'button', onclick: () => close(false) }, 'Annuller');
  const go = h(
    'button.btn',
    {
      type: 'button',
      onclick: async () => {
        go.disabled = true;
        note.textContent = WAITING;
        controller = new AbortController();
        const outcome = await attempt(controller.signal);
        go.disabled = false;
        if (typeof outcome === 'boolean') close(outcome);
        else note.textContent = outcome;
      },
    },
    byId('ind-knap')?.querySelector('svg')?.cloneNode(true),
    'Brug Face ID',
  );
  const { close, closed } = openSheet({
    look: '.trin-ark',
    titleId: 'trin-titel',
    title: 'Bekræft med Face ID',
    content: [
      h('p.sub', `${PURPOSE[kind]} Det kræver, at du lige viser, at det er dig.`),
      note,
      h('div.knapper', cancel, go),
    ],
    first: go,
    behind: [byId('app'), byId('login')],
  });
  return closed.finally(() => controller?.abort());
}
