import { h, icon } from '../core/dom.js';
import { lockMessage } from './e2e-keys.js';
import { stepUp } from './step-up.js';

/** Stands in for what only an unlocked device can read. */
export function lockedCard(title, text) {
  return h(
    'div.kort',
    h('div.kort-hoved', h('h2', title), h('span.tag.jam', icon('laas', 's'), 'Låst')),
    h('p.sub', lockMessage() || text),
    h(
      'div.knapper',
      h(
        'button.btn.lille.ost',
        { type: 'button', onclick: () => stepUp() },
        icon('face'),
        'Lås op',
      ),
    ),
  );
}
