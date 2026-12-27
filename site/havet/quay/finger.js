import { leaveStop } from './input.js';

const SLOP = 6;

const speedOf = (samples, event) => {
  const [t0, x0] = samples[0];
  const [t1, x1] = samples[samples.length - 1];
  const thrown = event.type === 'pointerup' && t1 - t0 > 10 && event.timeStamp - t1 < 80;
  return thrown ? ((x1 - x0) / (t1 - t0)) * 1000 : 0;
};

/** A drag moves the quay, also when it begins on a thing. A tap without a drag goes to `onTap`. */
export const followFinger = (root, view, { nav, walking, blocked, quiet, onTap }) => {
  let hand = null;
  let swallowUntil = 0;

  const drop = () => {
    walking.letGo(0);
    hand = null;
  };
  const down = event => {
    if (event.target.closest('.gade-pil')) return;
    if (hand) {
      drop();
      return;
    }
    if (event.button || !event.isPrimary || blocked()) return;
    hand = {
      id: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      engaged: false,
      caught: walking.grab() && event.pointerType !== 'mouse',
      onThing: Boolean(event.target.closest('button')),
      samples: [[event.timeStamp, event.clientX]],
    };
  };
  const move = event => {
    if (hand?.id !== event.pointerId) return;
    if (event.pointerType === 'mouse' && !event.buttons) {
      drop();
      return;
    }
    const dx = event.clientX - hand.x;
    const dy = event.clientY - hand.y;
    if (!hand.engaged) {
      if (Math.abs(dx) < SLOP && Math.abs(dy) < SLOP) return;
      if (Math.abs(dy) > Math.abs(dx)) {
        drop();
        return;
      }
      hand.engaged = true;
      leaveStop(nav);
      root.setPointerCapture?.(event.pointerId);
    }
    const { samples } = hand;
    samples.push([event.timeStamp, event.clientX]);
    while (samples.length > 2 && event.timeStamp - samples[0][0] > 100) samples.shift();
    walking.dragBy(dx / view.scale);
  };
  const up = event => {
    if (hand?.id !== event.pointerId) return;
    const { engaged, caught, onThing, samples } = hand;
    hand = null;
    walking.letGo(engaged && !quiet() ? speedOf(samples, event) / view.scale : 0);
    if (engaged || caught) swallowUntil = performance.now() + 500;
    else if (!onThing && event.type === 'pointerup') onTap(event);
  };
  const swallow = event => {
    if (performance.now() > swallowUntil) return;
    swallowUntil = 0;
    event.preventDefault();
    event.stopPropagation();
  };

  const holdPage = event => {
    if (hand?.engaged && event.cancelable) event.preventDefault();
  };

  root.addEventListener('touchmove', holdPage, { passive: false });
  root.addEventListener('pointerdown', down);
  root.addEventListener('pointermove', move);
  root.addEventListener('pointerup', up);
  root.addEventListener('pointercancel', up);
  root.addEventListener('click', swallow, true);

  /** A finger from the last visit is not a new one. */
  return () => (hand = null);
};
