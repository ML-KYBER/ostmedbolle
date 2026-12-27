import { PULL, TAP } from './walk.js';

const SLOP = 6;
const NEW_PUSH = 250;
const NOTCH_REST = 380;
const HOME_REST = 1000;
const LINE = 33;
const DIRECTIONS = { ArrowRight: 1, ArrowLeft: -1, d: 1, a: -1 };

const inside = (event, selector) =>
  event.target instanceof Element && event.target.closest(selector);

const keyOf = event => (event.key.length === 1 ? event.key.toLowerCase() : event.key);
const isNotch = event => event.deltaMode !== 0 || Math.abs(event.deltaY) >= 40;

const leaveStop = strip => {
  const focused = document.activeElement;
  if (focused instanceof HTMLElement && focused !== strip && strip.contains(focused))
    focused.blur();
};

const createPushes = ({ strip, walk, way }) => {
  let pushedAt = 0;
  let pushed = 0;
  let pulled = 0;
  let wakesAt = 0;
  let from;

  const isNew = (delta, now) =>
    now - pushedAt > NEW_PUSH || Math.abs(delta) > Math.abs(pushed) * 1.6 + 4;
  /** Says whether this push may go on past the end of the street, because it began there. */
  const follow = (delta, now) => {
    if (now >= wakesAt && isNew(delta, now)) {
      from = { barrier: way.atBarrier(walk.at), sign: walk.at >= way.sign - 2 };
      pulled = 0;
      leaveStop(strip);
    }
    pushedAt = now;
    pushed = delta;
    return delta > 0 ? from.sign : from.barrier;
  };
  const pull = distance => {
    pulled += distance;
    if (pulled < PULL) return;
    from.barrier = false;
    walk.goOut();
  };
  // The wheel or the swipe that led home may still be rolling when the town returns.
  const letRoll = () => {
    from = { barrier: false, sign: false };
    wakesAt = performance.now() + HOME_REST;
  };
  letRoll();
  return { follow, pull, letRoll };
};

const followWheel = ({ section, strip, calm, blocked, walk, way }) => {
  const pushes = createPushes({ strip, walk, way });
  let steppedAt = 0;

  const deaf = event =>
    calm || event.ctrlKey || event.target.closest('dialog, .nyhed, .privat') || blocked();

  section.addEventListener(
    'wheel',
    event => {
      if (deaf(event)) return;
      const sideways = Math.abs(event.deltaX) > Math.abs(event.deltaY);
      const delta = sideways ? event.deltaX : event.deltaY;
      if (!delta || (delta > 0 && walk.at >= way.mouth - 1)) return;
      event.preventDefault();
      event.stopPropagation();
      const now = performance.now();
      const free = pushes.follow(delta, now);
      if (!sideways && isNotch(event)) {
        if (now - steppedAt < NOTCH_REST) return;
        steppedAt = now;
        walk.stepHouse(Math.sign(delta), true, free);
        return;
      }
      const distance = delta * (event.deltaMode === 1 ? LINE : 1.1);
      if (free && distance < 0 && way.atBarrier(walk.at)) pushes.pull(-distance);
      else walk.nudge(distance, free);
    },
    { passive: false },
  );
  addEventListener('pageshow', pushes.letRoll);
};

const followKeys = ({ strip, calm, blocked, walk, way, stepIn }) => {
  let held = 0;
  let pressedAt = 0;
  const letKey = event => {
    const direction = held;
    held = 0;
    if (event.type === 'keyup' && event.timeStamp - pressedAt < TAP) walk.stepHouse(direction);
    else walk.release();
  };
  const pressDirection = (event, direction) => {
    event.preventDefault();
    leaveStop(strip);
    if (event.repeat) return;
    if (calm) {
      walk.stepHouse(direction);
      return;
    }
    held = direction;
    // The time of the press itself: a busy page hears of it late.
    pressedAt = event.timeStamp;
    walk.hold(direction);
  };

  addEventListener('keydown', event => {
    if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return;
    if (blocked()) return;
    if (inside(event, 'input, textarea, select, [contenteditable], dialog, .nyhed, .privat'))
      return;
    const key = keyOf(event);
    if (DIRECTIONS[key]) {
      pressDirection(event, DIRECTIONS[key]);
    } else if (key === 'Home' || key === 'End') {
      event.preventDefault();
      leaveStop(strip);
      walk.goTo(key === 'Home' ? 0 : way.last);
    } else if (key === 'ArrowDown' || (key === 'Enter' && !inside(event, 'a, button, summary'))) {
      event.preventDefault();
      stepIn();
    }
  });
  addEventListener('keyup', event => {
    if (held && DIRECTIONS[keyOf(event)] === held) letKey(event);
  });
  addEventListener('blur', event => held && letKey(event));
};

const followArrow = (button, direction, { strip, calm, blocked, walk }) => {
  let pointer = null;
  let downAt = 0;
  const up = event => {
    if (event.pointerId !== pointer) return;
    pointer = null;
    if (event.type === 'pointerup' && event.timeStamp - downAt < TAP) walk.stepHouse(direction);
    else walk.release();
  };
  button.addEventListener('pointerdown', event => {
    if (calm || event.button !== 0 || blocked()) return;
    pointer = event.pointerId;
    downAt = event.timeStamp;
    button.setPointerCapture(pointer);
    walk.hold(direction);
  });
  button.addEventListener('pointerup', up);
  button.addEventListener('pointercancel', up);
  button.addEventListener('lostpointercapture', up);
  // A click leaves no focus behind, on the arrow or on a house, so Enter goes in where he stands.
  button.addEventListener('mousedown', event => {
    event.preventDefault();
    leaveStop(strip);
  });
  button.addEventListener('contextmenu', event => event.preventDefault());
  button.addEventListener('click', event => {
    if ((calm || event.detail === 0) && !blocked()) walk.stepHouse(direction);
  });
};

const speedOf = (samples, event) => {
  const [t0, x0] = samples[0];
  const [t1, x1] = samples[samples.length - 1];
  const thrown = event.type === 'touchend' && t1 - t0 > 10 && event.timeStamp - t1 < 80;
  return thrown ? ((x1 - x0) / (t1 - t0)) * 1000 : 0;
};

const followTouch = ({ strip, blocked, walk }) => {
  let touch = null;
  let swallowUntil = 0;
  const finger = event => [...event.changedTouches].find(t => t.identifier === touch?.id);
  const drop = () => {
    walk.letGo(0);
    touch = null;
  };

  const start = event => {
    if (event.touches.length > 1) {
      if (touch) drop();
      return;
    }
    if (blocked()) return;
    const [t] = event.changedTouches;
    touch = {
      id: t.identifier,
      x: t.clientX,
      y: t.clientY,
      engaged: false,
      caught: walk.grab(),
      samples: [[event.timeStamp, t.clientX]],
    };
  };
  const move = event => {
    const t = touch && finger(event);
    if (!t) return;
    const dx = t.clientX - touch.x;
    const dy = t.clientY - touch.y;
    if (!touch.engaged) {
      if (Math.abs(dx) < SLOP && Math.abs(dy) < SLOP) return;
      if (Math.abs(dy) > Math.abs(dx)) return drop();
      touch.engaged = true;
      leaveStop(strip);
    }
    if (event.cancelable) event.preventDefault();
    const { samples } = touch;
    samples.push([event.timeStamp, t.clientX]);
    while (samples.length > 2 && event.timeStamp - samples[0][0] > 100) samples.shift();
    walk.dragBy(dx);
  };
  const end = event => {
    if (!touch || !finger(event)) return;
    const { engaged, caught, samples } = touch;
    touch = null;
    walk.letGo(engaged ? speedOf(samples, event) : 0);
    if (engaged || caught) swallowUntil = performance.now() + 500;
  };
  const swallow = event => {
    if (performance.now() > swallowUntil) return;
    swallowUntil = 0;
    event.preventDefault();
    event.stopPropagation();
  };

  strip.style.touchAction = 'pinch-zoom';
  strip.addEventListener('touchstart', start, { passive: true });
  strip.addEventListener('touchmove', move, { passive: false });
  strip.addEventListener('touchend', end, { passive: true });
  strip.addEventListener('touchcancel', end, { passive: true });
  strip.addEventListener('click', swallow, true);
};

export function setupStreetInput(town) {
  followWheel(town);
  followKeys(town);
  followArrow(town.prev, -1, town);
  followArrow(town.next, 1, town);
  if (!town.calm) followTouch(town);
}
