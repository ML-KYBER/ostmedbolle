const TAP_MS = 450;
const TAP_PIXELS = 7;
const VERTICAL_GAIN = 1.6;
const SAMPLE_MS = 90;
const STALE_MS = 70;
const WHEEL_GAP_MS = 140;
const NOTCH_GAP_MS = 70;
const NOTCH_PIXELS = 100;
const WHEEL_SLOT_PIXELS = 0.9;
const KEY_STEPS = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 };
const SKIP = 'input, textarea, select, [contenteditable], .sm, dialog, [role="dialog"]';

export const createInput = (canvas, { measure, locked, on }) => {
  let drag = null,
    wheel = null;

  const toSlots = (dx, dy) => {
    const { slotPixels } = measure();
    return (-dx + dy * VERTICAL_GAIN) / slotPixels;
  };

  const velocity = samples => {
    const last = samples[samples.length - 1];
    if (!last || performance.now() - last.time > STALE_MS) return 0;
    const first = samples.find(sample => last.time - sample.time <= SAMPLE_MS) || last;
    if (last.time <= first.time) return 0;
    return ((last.slots - first.slots) / (last.time - first.time)) * 1000;
  };

  const down = event => {
    if (locked() || drag || (event.pointerType === 'mouse' && event.button !== 0)) return;
    if (!event.isPrimary) return;
    drag = {
      id: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      time: performance.now(),
      far: 0,
      samples: [],
    };
    try {
      canvas.setPointerCapture(event.pointerId);
    } catch (error) {
      drag.loose = true;
    }
    canvas.style.cursor = 'grabbing';
    on.grab();
  };

  const move = event => {
    if (!drag || event.pointerId !== drag.id) return;
    const dx = event.clientX - drag.x,
      dy = event.clientY - drag.y,
      slots = toSlots(dx, dy);
    drag.far = Math.max(drag.far, Math.hypot(dx, dy));
    drag.samples.push({ time: performance.now(), slots });
    if (drag.samples.length > 12) drag.samples.shift();
    on.drag(slots);
  };

  const up = event => {
    if (!drag || event.pointerId !== drag.id) return;
    const made = drag,
      rect = canvas.getBoundingClientRect(),
      tap =
        event.type === 'pointerup' &&
        performance.now() - made.time < TAP_MS &&
        made.far < TAP_PIXELS;
    drag = null;
    canvas.style.cursor = 'grab';
    if (!made.loose && canvas.hasPointerCapture(event.pointerId))
      canvas.releasePointerCapture(event.pointerId);
    on.release(tap ? 0 : velocity(made.samples));
    if (tap) on.tap(event.clientX - rect.left, event.clientY - rect.top);
  };

  const wheelEnd = () => {
    const made = wheel;
    wheel = null;
    if (made && made.glide) on.release(made.speed);
  };

  const onWheel = event => {
    event.preventDefault();
    if (locked()) return;
    const now = performance.now(),
      amount = event.deltaMode === 1 ? event.deltaY * 33 : event.deltaY,
      sideways = event.deltaMode === 1 ? event.deltaX * 33 : event.deltaX;
    if (!wheel) {
      const notch =
        event.deltaMode === 1 ||
        (Math.abs(amount) >= NOTCH_PIXELS && Number.isInteger(amount) && sideways === 0);
      wheel = { glide: !notch, last: now, step: 0, speed: 0 };
      if (wheel.glide) on.grab();
    }
    const gap = now - wheel.last;
    wheel.last = now;
    clearTimeout(wheel.timer);
    wheel.timer = setTimeout(wheelEnd, WHEEL_GAP_MS);
    if (wheel.glide) {
      const slots = (amount + sideways) / (measure().slotPixels * WHEEL_SLOT_PIXELS);
      wheel.speed += (slots / Math.max(0.008, gap / 1000) - wheel.speed) * 0.3;
      on.nudge(slots);
    } else if (now - wheel.step > NOTCH_GAP_MS && amount + sideways !== 0) {
      wheel.step = now;
      on.step(Math.sign(amount + sideways));
    }
  };

  const key = event => {
    if (locked() || event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.target.closest?.(SKIP)) return;
    if (KEY_STEPS[event.key]) on.step(KEY_STEPS[event.key]);
    else if (event.key === 'Home') on.edge(false);
    else if (event.key === 'End') on.edge(true);
    else return;
    event.preventDefault();
  };

  canvas.style.touchAction = 'none';
  canvas.style.cursor = 'grab';
  canvas.addEventListener('pointerdown', down);
  canvas.addEventListener('pointermove', move);
  canvas.addEventListener('pointerup', up);
  canvas.addEventListener('pointercancel', up);
  canvas.addEventListener('wheel', onWheel, { passive: false });
  addEventListener('keydown', key);

  return {
    cancel: () => {
      if (drag && !drag.loose && canvas.hasPointerCapture(drag.id))
        canvas.releasePointerCapture(drag.id);
      drag = null;
      clearTimeout(wheel?.timer);
      wheel = null;
      canvas.style.cursor = 'grab';
    },
    dispose: () => {
      clearTimeout(wheel?.timer);
      canvas.removeEventListener('pointerdown', down);
      canvas.removeEventListener('pointermove', move);
      canvas.removeEventListener('pointerup', up);
      canvas.removeEventListener('pointercancel', up);
      canvas.removeEventListener('wheel', onWheel);
      removeEventListener('keydown', key);
      canvas.style.cursor = '';
      canvas.style.touchAction = '';
    },
  };
};
