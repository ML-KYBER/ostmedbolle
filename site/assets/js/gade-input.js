const TAP = 200;
const SLOP = 6;
const inside = (event, selector) =>
  event.target instanceof Element && event.target.closest(selector);
const keyOf = event => (event.key.length === 1 ? event.key.toLowerCase() : event.key);
const DIRECTIONS = { ArrowRight: 1, ArrowLeft: -1, d: 1, a: -1 };

export function setupStreetInput(town) {
  const { section, strip, prev, next, calm, blocked } = town;
  let cooldown = 0;
  let wheelAt = 0;
  let wheelDelta = 0;
  let free = false;
  section.addEventListener(
    'wheel',
    event => {
      if (calm || event.ctrlKey) return;
      if (event.target.closest('dialog, .nyhed, .privat')) return;
      if (blocked()) return;
      const sideways = Math.abs(event.deltaX) > Math.abs(event.deltaY);
      const delta = sideways ? event.deltaX : event.deltaY;
      const [low, high] = town.bounds();
      const p = town.position();
      if (!delta || (delta < 0 && p <= low + 1) || (delta > 0 && p >= high - 1)) return;
      event.preventDefault();
      event.stopPropagation();
      const now = performance.now();
      if (now - wheelAt > 250 || Math.abs(delta) > Math.abs(wheelDelta) * 1.6 + 4)
        free = town.beyond();
      wheelAt = now;
      wheelDelta = delta;
      if (!sideways && (event.deltaMode !== 0 || Math.abs(delta) >= 40)) {
        if (now - cooldown < 380) return;
        cooldown = now;
        town.stepHouse(Math.sign(delta), true, free);
        return;
      }
      town.nudge(delta * (event.deltaMode === 1 ? 33 : 1.1), free);
    },
    { passive: false },
  );

  const leaveStop = () => {
    const focused = document.activeElement;
    if (focused instanceof HTMLElement && focused !== strip && strip.contains(focused))
      focused.blur();
  };
  let held = 0;
  let pressedAt = 0;
  const letKey = tap => {
    const direction = held;
    held = 0;
    if (tap && performance.now() - pressedAt < TAP) town.stepHouse(direction);
    else town.release();
  };
  addEventListener('keydown', event => {
    if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return;
    if (blocked()) return;
    if (inside(event, 'input, textarea, select, [contenteditable], dialog, .nyhed, .privat'))
      return;
    const key = keyOf(event);
    const direction = DIRECTIONS[key];
    if (direction) {
      event.preventDefault();
      leaveStop();
      if (event.repeat) return;
      if (calm) return town.stepHouse(direction);
      held = direction;
      pressedAt = performance.now();
      town.hold(direction);
    } else if (key === 'Home' || key === 'End') {
      event.preventDefault();
      leaveStop();
      town.goTo(key === 'Home' ? 0 : town.last);
    } else if (key === 'ArrowDown' || (key === 'Enter' && !inside(event, 'a, button, summary'))) {
      event.preventDefault();
      town.stepIn();
    }
  });
  addEventListener('keyup', event => {
    if (held && DIRECTIONS[keyOf(event)] === held) letKey(true);
  });
  addEventListener('blur', () => held && letKey(false));

  for (const [button, direction] of [
    [prev, -1],
    [next, 1],
  ]) {
    let pointer = null;
    let downAt = 0;
    button.addEventListener('pointerdown', event => {
      if (calm || event.button !== 0 || blocked()) return;
      pointer = event.pointerId;
      downAt = performance.now();
      button.setPointerCapture(pointer);
      town.hold(direction);
    });
    const up = event => {
      if (event.pointerId !== pointer) return;
      pointer = null;
      if (event.type === 'pointerup' && performance.now() - downAt < TAP) town.stepHouse(direction);
      else town.release();
    };
    button.addEventListener('pointerup', up);
    button.addEventListener('pointercancel', up);
    button.addEventListener('lostpointercapture', up);
    button.addEventListener('contextmenu', event => event.preventDefault());
    button.addEventListener('click', event => {
      if ((calm || event.detail === 0) && !blocked()) town.stepHouse(direction);
    });
  }

  if (calm) return;
  strip.style.touchAction = 'pinch-zoom';
  let touch = null;
  let swallowUntil = 0;
  const finger = event => [...event.changedTouches].find(t => t.identifier === touch?.id);
  strip.addEventListener(
    'touchstart',
    event => {
      if (event.touches.length > 1) {
        if (touch) town.letGo(0);
        touch = null;
        return;
      }
      if (blocked()) return;
      const t = event.changedTouches[0];
      touch = {
        id: t.identifier,
        x: t.clientX,
        y: t.clientY,
        engaged: false,
        caught: town.grab(),
        samples: [[event.timeStamp, t.clientX]],
      };
    },
    { passive: true },
  );
  strip.addEventListener(
    'touchmove',
    event => {
      const t = touch && finger(event);
      if (!t) return;
      const dx = t.clientX - touch.x;
      const dy = t.clientY - touch.y;
      if (!touch.engaged) {
        if (Math.abs(dx) < SLOP && Math.abs(dy) < SLOP) return;
        if (Math.abs(dy) > Math.abs(dx)) {
          town.letGo(0);
          touch = null;
          return;
        }
        touch.engaged = true;
      }
      if (event.cancelable) event.preventDefault();
      const { samples } = touch;
      samples.push([event.timeStamp, t.clientX]);
      while (samples.length > 2 && event.timeStamp - samples[0][0] > 100) samples.shift();
      town.dragBy(dx);
    },
    { passive: false },
  );
  const end = event => {
    if (!touch || !finger(event)) return;
    const { engaged, caught, samples } = touch;
    touch = null;
    let speed = 0;
    const [t0, x0] = samples[0];
    const [t1, x1] = samples[samples.length - 1];
    if (engaged && event.type === 'touchend' && t1 - t0 > 10 && event.timeStamp - t1 < 80)
      speed = ((x1 - x0) / (t1 - t0)) * 1000;
    town.letGo(speed);
    if (engaged || caught) swallowUntil = performance.now() + 500;
  };
  strip.addEventListener('touchend', end, { passive: true });
  strip.addEventListener('touchcancel', end, { passive: true });
  strip.addEventListener(
    'click',
    event => {
      if (performance.now() > swallowUntil) return;
      swallowUntil = 0;
      event.preventDefault();
      event.stopPropagation();
    },
    true,
  );
}
