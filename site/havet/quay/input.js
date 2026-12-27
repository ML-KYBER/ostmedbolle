const TAP = 200;
const NEW_PUSH = 250;
const NOTCH_REST = 380;
const LINE = 33;
const LANDING_REST = 1000;
const BUSY = 100;
const DIRECTIONS = { arrowright: 1, arrowleft: -1, d: 1, a: -1 };
const PRESSES = ['enter', ' '];

const inside = (event, selector) =>
  event.target instanceof Element && event.target.closest(selector);

export const leaveStop = nav => {
  const focused = document.activeElement;
  if (nav.contains(focused)) focused.blur();
};

export const followKeys = (nav, { walking, quiet, blocked, onUse, onKey }) => {
  let held = 0;
  let pressedAt = 0;
  const letKey = tap => {
    const direction = held;
    held = 0;
    if (tap && performance.now() - pressedAt < TAP) walking.step(direction);
    else walking.release();
  };
  const pressDirection = (event, direction) => {
    leaveStop(nav);
    if (event.repeat) return;
    if (quiet()) {
      walking.step(direction);
      return;
    }
    held = direction;
    pressedAt = performance.now();
    walking.hold(direction);
  };
  const goTo = spot => {
    leaveStop(nav);
    walking.go(spot);
  };
  const actions = {
    arrowup: walking.jump,
    w: walking.jump,
    ' ': walking.jump,
    enter: onUse,
    arrowdown: onUse,
    home: () => goTo(-Infinity),
    end: () => goTo(Infinity),
  };
  const forOthers = (event, key) =>
    event.defaultPrevented ||
    event.altKey ||
    event.ctrlKey ||
    event.metaKey ||
    inside(event, 'input, textarea, select, dialog') ||
    (PRESSES.includes(key) && inside(event, 'button, a'));

  addEventListener('keydown', event => {
    const key = event.key.toLowerCase();
    if (blocked() || forOthers(event, key)) return;
    if (DIRECTIONS[key]) {
      event.preventDefault();
      pressDirection(event, DIRECTIONS[key]);
    } else if (actions[key]) {
      event.preventDefault();
      if (!event.repeat) actions[key]();
    } else if (!event.repeat) onKey(key);
  });
  addEventListener('keyup', event => {
    if (held && DIRECTIONS[event.key.toLowerCase()] === held) letKey(true);
  });
  addEventListener('blur', () => held && letKey(false));
};

const isNotch = event => event.deltaMode !== 0 || Math.abs(event.deltaY) >= 40;

/** `awake` counts the milliseconds in which the page could hear a push. */
export const followWheel = (root, view, { nav, walking, blocked, awake }) => {
  let steppedAt = 0;
  let pushedAt = 0;
  let heardAt = 0;
  let pushed = 0;
  let free = false;
  let landedAt = 0;
  let rolling = false;

  const isNewPush = (delta, now) => {
    const rest = now - pushedAt;
    const wasBusy = performance.now() - heardAt - rest > BUSY;
    return rest > NEW_PUSH || (!wasBusy && Math.abs(delta) > Math.abs(pushed) * 1.6 + 4);
  };

  root.addEventListener(
    'wheel',
    event => {
      if (event.ctrlKey || blocked()) return;
      const sideways = Math.abs(event.deltaX) > Math.abs(event.deltaY);
      const delta = sideways ? event.deltaX : event.deltaY;
      if (!delta) return;
      event.preventDefault();
      const now = awake();
      const fresh = isNewPush(delta, now);
      if (fresh) free = walking.atSign();
      rolling &&= !fresh || now - landedAt < LANDING_REST;
      pushedAt = now;
      heardAt = performance.now();
      pushed = delta;
      if (rolling) return;
      if (fresh) leaveStop(nav);
      if (!sideways && isNotch(event)) {
        if (now - steppedAt < NOTCH_REST) return;
        steppedAt = now;
        walking.step(Math.sign(delta), free);
        return;
      }
      walking.nudge((delta * (event.deltaMode === 1 ? LINE : 1.1)) / view.scale, free);
    },
    { passive: false },
  );

  /** A wheel that still rolls when he lands is not a push. */
  return () => {
    landedAt = awake();
    rolling = true;
  };
};
