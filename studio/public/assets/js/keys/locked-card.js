import { h, icon } from '../core/dom.js';
import { canUnlock, lockMessage } from './lock-reasons.js';
import { stepUp } from './step-up.js';

/** Stands in for what only an unlocked device can read. */
export function lockedCard(title, text) {
  return h(
    'div.kort',
    h('div.kort-hoved', h('h2', title), h('span.tag.jam', icon('laas', 's'), 'Låst')),
    h('p.sub', lockMessage() || text),
    canUnlock()
      ? h(
          'div.knapper',
          h(
            'button.btn.lille.ost',
            { type: 'button', onclick: () => stepUp('laas-op') },
            icon('face'),
            'Lås op',
          ),
        )
      : null,
  );
}
