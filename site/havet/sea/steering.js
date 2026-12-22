const DEAD = 9;
const FULL = 62;
const KEYS = {
  ArrowUp: 'up',
  KeyW: 'up',
  ArrowDown: 'down',
  KeyS: 'down',
  ArrowLeft: 'left',
  KeyA: 'left',
  ArrowRight: 'right',
  KeyD: 'right',
};
const ACTIONS = { Space: 'horn', KeyM: 'chart', KeyK: 'look', KeyB: 'look', Enter: 'land' };

const typing = target =>
  target instanceof Element && target.closest('input, textarea, select, dialog, [role="dialog"]');
const onControl = target => target instanceof Element && target.closest('button, a');

export const createSteering = ({ surface, thumb, onAction }) => {
  const held = new Set(),
    drag = { id: null, x: 0, y: 0, dx: 0, dy: 0, moved: 0, mouse: false };
  let live = false,
    looking = false,
    used = null;

  const showThumb = () => {
    if (!thumb) return;
    thumb.hidden = drag.id === null || looking || drag.moved < DEAD;
    if (thumb.hidden) return;
    const size = Math.hypot(drag.dx, drag.dy) || 1,
      share = Math.min(1, size / FULL);
    thumb.style.transform = `translate(${drag.x}px, ${drag.y}px)`;
    thumb.style.setProperty('--x', `${((drag.dx / size) * share * 34).toFixed(1)}px`);
    thumb.style.setProperty('--y', `${((drag.dy / size) * share * 34).toFixed(1)}px`);
  };

  const release = () => {
    drag.id = null;
    drag.dx = drag.dy = drag.moved = 0;
    showThumb();
  };

  surface.addEventListener('pointerdown', event => {
    if (!live || drag.id !== null || event.button > 0) return;
    Object.assign(drag, {
      id: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      dx: 0,
      dy: 0,
      moved: 0,
      mouse: event.pointerType === 'mouse',
    });
    try {
      surface.setPointerCapture(event.pointerId);
    } catch (error) {
      drag.mouse = event.pointerType === 'mouse';
    }
    used = drag.mouse ? 'mus' : 'finger';
  });
  surface.addEventListener('pointermove', event => {
    if (event.pointerId !== drag.id) return;
    drag.dx = event.clientX - drag.x;
    drag.dy = event.clientY - drag.y;
    drag.moved = Math.max(drag.moved, Math.hypot(drag.dx, drag.dy));
    showThumb();
  });
  for (const name of ['pointerup', 'pointercancel', 'lostpointercapture'])
    surface.addEventListener(name, event => {
      if (event.pointerId !== drag.id) return;
      const tap = name === 'pointerup' && drag.moved < DEAD;
      if (tap && live) onAction('tap', { x: event.clientX, y: event.clientY });
      release();
    });

  addEventListener('keydown', event => {
    if (!live || event.metaKey || event.ctrlKey || event.altKey || typing(event.target)) return;
    const way = KEYS[event.code];
    if (way) {
      event.preventDefault();
      held.add(way);
      used = 'taster';
      return;
    }
    const action = ACTIONS[event.code];
    if (!action || event.repeat) return;
    if ((event.code === 'Enter' || event.code === 'Space') && onControl(event.target)) return;
    event.preventDefault();
    used = 'taster';
    onAction(action, { down: true, key: true });
  });
  addEventListener('keyup', event => {
    if (KEYS[event.code]) held.delete(KEYS[event.code]);
    if (ACTIONS[event.code] === 'horn' && live) onAction('horn-op', {});
  });
  addEventListener('blur', () => {
    held.clear();
    release();
  });

  const output = { throttle: 0, wheel: 0, aim: null, active: false, lookX: 0, lookY: 0 };

  return {
    get used() {
      return used;
    },
    get dragging() {
      return drag.id !== null && drag.moved >= DEAD;
    },
    setLive(on) {
      live = on;
      if (on) return;
      held.clear();
      release();
    },
    setLooking(on) {
      looking = on;
      drag.x += drag.dx;
      drag.y += drag.dy;
      drag.dx = drag.dy = 0;
      showThumb();
    },
    takeDrag() {
      const by = { x: drag.dx, y: drag.dy };
      drag.x += drag.dx;
      drag.y += drag.dy;
      drag.dx = drag.dy = 0;
      return by;
    },
    read(viewHeading) {
      const left = held.has('left'),
        right = held.has('right');
      output.wheel = (right ? 1 : 0) - (left ? 1 : 0);
      output.throttle = held.has('up') ? 1 : held.has('down') ? -0.28 : 0;
      output.aim = null;
      output.lookX = output.wheel;
      output.lookY = (held.has('up') ? 1 : 0) - (held.has('down') ? 1 : 0);
      if (!looking && drag.id !== null) {
        const size = Math.hypot(drag.dx, drag.dy);
        if (size > DEAD) {
          output.aim = viewHeading - Math.atan2(drag.dx, -drag.dy);
          output.throttle = 0.35 + 0.65 * Math.min(1, (size - DEAD) / (FULL - DEAD));
        }
      }
      output.active = output.throttle !== 0 || output.wheel !== 0 || output.aim !== null;
      return output;
    },
  };
};
