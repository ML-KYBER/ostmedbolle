const DRAG_SHARE = 0.2;
const KEY_RATE = 2.6;
const KEYS = { ArrowLeft: -1, ArrowRight: 1, a: -1, d: 1, A: -1, D: 1 };

export const createSteer = canvas => {
  let goal = 0,
    drag = null,
    held = 0,
    active = false;
  const pressed = new Set();

  const down = event => {
    if (!active || drag || !event.isPrimary) return;
    drag = { id: event.pointerId, x: event.clientX, from: goal };
    try {
      canvas.setPointerCapture(event.pointerId);
    } catch {
      drag.loose = true;
    }
  };
  const move = event => {
    if (!drag || event.pointerId !== drag.id) return;
    const reach = Math.max(120, Math.min(innerWidth, 900) * DRAG_SHARE);
    goal = Math.max(-1, Math.min(1, drag.from + (event.clientX - drag.x) / reach));
  };
  const up = event => {
    if (drag && event.pointerId === drag.id) drag = null;
  };
  const key = event => {
    if (!active || !(event.key in KEYS) || event.metaKey || event.ctrlKey || event.altKey) return;
    event.preventDefault();
    if (event.type === 'keydown') pressed.add(KEYS[event.key]);
    else pressed.delete(KEYS[event.key]);
    held = [...pressed].reduce((sum, value) => sum + value, 0);
  };
  const blur = () => {
    pressed.clear();
    held = 0;
  };

  canvas.addEventListener('pointerdown', down);
  canvas.addEventListener('pointermove', move);
  canvas.addEventListener('pointerup', up);
  canvas.addEventListener('pointercancel', up);
  addEventListener('keydown', key);
  addEventListener('keyup', key);
  addEventListener('blur', blur);

  return {
    start: () => {
      active = true;
      goal = 0;
      drag = null;
      blur();
    },
    stop: () => {
      active = false;
      drag = null;
      blur();
    },
    read: dt => {
      if (held) goal = Math.max(-1, Math.min(1, goal + held * KEY_RATE * dt));
      return goal;
    },
    get goal() {
      return goal;
    },
    dispose: () => {
      canvas.removeEventListener('pointerdown', down);
      canvas.removeEventListener('pointermove', move);
      canvas.removeEventListener('pointerup', up);
      canvas.removeEventListener('pointercancel', up);
      removeEventListener('keydown', key);
      removeEventListener('keyup', key);
      removeEventListener('blur', blur);
    },
  };
};
