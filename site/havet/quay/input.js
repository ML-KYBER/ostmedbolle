import { dialogueOpen } from '../../assets/js/town/dialogue.js';
import { cardOpen } from '../cards/card.js';

const TAP_MS = 260;
const TAP_PX = 12;
const LEFT = ['arrowleft', 'a'];
const RIGHT = ['arrowright', 'd'];
const UP = ['arrowup', 'w', ' '];

export const createInput = (root, view, { onHold, onTap, onRelease, onJump, onUse, onKey }) => {
  const held = new Set();
  let pointer = null;

  const at = event => {
    const box = root.getBoundingClientRect();
    return { px: event.clientX - box.left, py: event.clientY - box.top };
  };

  const down = event => {
    if (event.button || pointer || event.target.closest('button')) return;
    const spot = at(event);
    pointer = { id: event.pointerId, ...spot, from: spot, since: performance.now() };
    root.setPointerCapture?.(event.pointerId);
    onHold(view.worldX(spot.px));
  };

  const move = event => {
    if (pointer?.id === event.pointerId) Object.assign(pointer, at(event));
  };

  const up = event => {
    if (pointer?.id !== event.pointerId) return;
    const { px, py, from, since } = pointer;
    pointer = null;
    const tap =
      performance.now() - since < TAP_MS && Math.hypot(px - from.px, py - from.py) < TAP_PX;
    if (tap && event.type === 'pointerup') onTap(view.worldX(px), view.worldY(py));
    else onRelease();
  };

  const busy = event =>
    cardOpen() ||
    event.altKey ||
    event.ctrlKey ||
    event.metaKey ||
    event.target.closest?.('input, textarea, select, dialog');

  const keydown = event => {
    if (busy(event)) return;
    const key = event.key.toLowerCase();
    const onControl = event.target.closest?.('button, a');
    if (LEFT.includes(key) || RIGHT.includes(key)) {
      event.preventDefault();
      held.add(LEFT.includes(key) ? 'left' : 'right');
      return;
    }
    if (dialogueOpen()) return;
    if (UP.includes(key) && !(key === ' ' && onControl)) {
      event.preventDefault();
      if (!event.repeat) onJump();
    } else if (key === 'enter' && !onControl) {
      event.preventDefault();
      if (!event.repeat) onUse();
    } else if (!event.repeat) onKey(key);
  };

  const keyup = event => {
    const key = event.key.toLowerCase();
    if (LEFT.includes(key)) held.delete('left');
    if (RIGHT.includes(key)) held.delete('right');
  };

  const release = () => {
    held.clear();
    pointer = null;
  };

  const wiring = [
    [root, 'pointerdown', down],
    [root, 'pointermove', move],
    [root, 'pointerup', up],
    [root, 'pointercancel', up],
    [window, 'keydown', keydown],
    [window, 'keyup', keyup],
    [window, 'blur', release],
  ];

  return {
    listen() {
      wiring.forEach(([target, type, listener]) => target.addEventListener(type, listener));
    },
    silence() {
      wiring.forEach(([target, type, listener]) => target.removeEventListener(type, listener));
      release();
    },
    release,
    get push() {
      return (held.has('right') ? 1 : 0) - (held.has('left') ? 1 : 0);
    },
    get holdingAt() {
      return pointer && performance.now() - pointer.since >= TAP_MS
        ? view.worldX(pointer.px)
        : null;
    },
  };
};
