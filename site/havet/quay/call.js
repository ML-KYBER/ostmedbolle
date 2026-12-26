import { el } from '../cards/dom.js';
import { QUAY } from '../game/lines.js';
import { CAPTAIN } from './set.js';

const SHOUT = 0.9;
const FETCH = 3.6;

export const createCall = (layer, view, { onShout, onFetch }) => {
  const bubble = el('div', { class: 'kaj-raab', hidden: true }, el('span', {}, QUAY.call));
  let still = 0;
  let shouted = false;
  let touched = false;
  layer.append(bubble);
  view.put(bubble, { x: CAPTAIN.x + CAPTAIN.width / 2, y: CAPTAIN.y - 16 });

  const touch = () => (touched = true);
  for (const kind of ['pointerdown', 'keydown']) document.addEventListener(kind, touch, true);

  return {
    reset() {
      still = 0;
      shouted = touched = false;
      bubble.hidden = true;
    },
    update(dt, waiting) {
      still = waiting ? still + dt : 0;
      bubble.hidden = still < SHOUT;
      if (!bubble.hidden && !shouted) {
        shouted = true;
        onShout();
      }
      if (still < FETCH || touched) return;
      touched = true;
      onFetch();
    },
  };
};
