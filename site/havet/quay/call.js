import { el } from '../cards/dom.js';
import { clamp } from '../../assets/js/core/numbers.js';
import { QUAY } from '../game/lines.js';
import { CAPTAIN, NAME_ENDS } from './set.js';

const SHOUT = 0.9;
const FETCH = 3.6;
const MARGIN = 8;
const HOLDS_ON = 20;

/** The bubble above the captain. It is a part of his button, so a tap on it is a tap on him. */
export const createCall = (button, view, { onShout, onFetch }) => {
  const text = el('span');
  const bubble = el('span', { class: 'kaj-raab', hidden: true }, text);
  const name = button.getAttribute('aria-label');
  let age = 0;
  let shouted = false;
  let touched = false;
  let half = 0;
  let pushed = 0;
  button.append(bubble);

  const touch = () => (touched = true);
  for (const kind of ['pointerdown', 'keydown']) document.addEventListener(kind, touch, true);

  const measure = () => (half = text.offsetWidth / 2);

  const write = words => {
    if (bubble.hidden === !words && text.textContent === words) return;
    bubble.hidden = !words;
    text.textContent = words;
    button.setAttribute('aria-label', words ? `${name}: ${words}` : name);
    measure();
  };

  const findRoom = () => {
    const at = view.screenX(CAPTAIN.x + CAPTAIN.width / 2);
    const wide = view.width * view.scale;
    bubble.classList.toggle('udenfor', at < 0 || at > wide);
    const room = half + MARGIN;
    const free = Math.max(at, view.screenX(NAME_ENDS) + room);
    const most = Math.max(0, half - HOLDS_ON);
    const wanted = clamp(free, room, Math.max(room, wide - room)) - at;
    const push = Math.round(clamp(wanted, -most, most));
    if (push === pushed) return;
    pushed = push;
    text.style.setProperty('--skub', `${push}px`);
  };

  return {
    measure,

    reset() {
      age = 0;
      shouted = touched = false;
      write('');
    },

    /** `alone`: he has not met the visitor, who stands still. `news`: what he can tell now. */
    update(dt, { alone, news }) {
      age = alone || news ? age + dt : 0;
      const words = alone ? QUAY.call : news;
      write(age < SHOUT ? '' : words);
      if (bubble.hidden) return;
      findRoom();
      if (!alone) return;
      if (!shouted) {
        shouted = true;
        onShout();
      }
      if (age < FETCH || touched) return;
      touched = true;
      onFetch();
    },
  };
};
