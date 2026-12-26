import { clamp } from '../../assets/js/core/numbers.js';

const TAP_PIXELS = 7;
const TAP_MS = 450;
const TURN_PER_PIXEL = 0.006;
const KEY_TURN = 0.12;
const MAX_WHEEL = 120;

const watchPointers = ({ element, turn, zoom, panBy, onTap, onTouch }) => {
  const pointers = new Map();
  let pinchSpan = 0;
  let down = null;

  const pinch = () => {
    const [a, b] = [...pointers.values()];
    return { span: Math.hypot(a.x - b.x, a.y - b.y), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  };

  const isTap = event =>
    event.type === 'pointerup' &&
    down &&
    event.timeStamp - down.at < TAP_MS &&
    Math.hypot(event.clientX - down.x, event.clientY - down.y) < TAP_PIXELS;

  element.addEventListener('pointerdown', event => {
    element.setPointerCapture(event.pointerId);
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    down = pointers.size === 1 ? { x: event.clientX, y: event.clientY, at: event.timeStamp } : null;
    if (pointers.size === 2) pinchSpan = pinch().span;
    onTouch();
  });

  element.addEventListener('pointermove', event => {
    const last = pointers.get(event.pointerId);
    if (!last) return;
    const dx = event.clientX - last.x;
    const dy = event.clientY - last.y;
    const before = pointers.size === 2 ? pinch() : null;
    last.x = event.clientX;
    last.y = event.clientY;
    if (pointers.size === 1) {
      turn(-dx * TURN_PER_PIXEL, -dy * TURN_PER_PIXEL);
    } else if (before) {
      const after = pinch();
      if (pinchSpan > 0 && after.span > 0) zoom(pinchSpan / after.span);
      panBy(after.x - before.x, after.y - before.y);
      pinchSpan = after.span;
    }
  });

  const release = event => {
    if (!pointers.has(event.pointerId)) return;
    pointers.delete(event.pointerId);
    pinchSpan = 0;
    if (isTap(event)) {
      const box = element.getBoundingClientRect();
      onTap(event.clientX - box.left, event.clientY - box.top);
    }
    down = null;
  };
  element.addEventListener('pointerup', release);
  element.addEventListener('pointercancel', release);
};

const watchWheel = ({ element, zoom }) =>
  element.addEventListener(
    'wheel',
    event => {
      event.preventDefault();
      zoom(Math.exp(clamp(event.deltaY, -MAX_WHEEL, MAX_WHEEL) * 0.0014));
    },
    { passive: false },
  );

const watchKeys = ({ turn, zoom, ignoreKeys }) => {
  const actions = {
    ArrowLeft: () => turn(-KEY_TURN, 0),
    ArrowRight: () => turn(KEY_TURN, 0),
    ArrowUp: () => turn(0, -KEY_TURN),
    ArrowDown: () => turn(0, KEY_TURN),
    '+': () => zoom(0.85),
    '=': () => zoom(0.85),
    '-': () => zoom(1.18),
  };
  addEventListener('keydown', event => {
    if (event.target.closest?.(ignoreKeys) || event.altKey || event.ctrlKey || event.metaKey)
      return;
    const action = actions[event.key];
    if (!action) return;
    event.preventDefault();
    action();
  });
};

export const watchCameraInput = controls => {
  watchPointers(controls);
  watchWheel(controls);
  watchKeys(controls);
};
