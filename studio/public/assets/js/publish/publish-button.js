import { h } from '../core/dom.js';
import { publishNow } from './publish.js';
import { state, subscribe } from '../core/state.js';
import { syncPending } from '../places/place-data.js';

export function publishButton() {
  const button = h(
    'button.btn.lille.ost.udgiv-knap',
    {
      type: 'button',
      hidden: !(state.pending > 0),
      'aria-haspopup': 'dialog',
      onclick: async () => {
        button.disabled = true;
        try {
          await publishNow();
        } catch (error) {
          return;
        } finally {
          button.disabled = false;
        }
      },
    },
    'Udgiv',
  );
  const stop = subscribe(() => {
    button.hidden = !(state.pending > 0);
  });
  syncPending();
  return { button, stop };
}
