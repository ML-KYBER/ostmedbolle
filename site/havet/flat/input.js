const REACH = 64;
const TAP_TIME = 260;
const TAP_MOVE = 14;
const MOVE = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
  KeyA: [-1, 0],
  KeyD: [1, 0],
  KeyW: [0, -1],
  KeyS: [0, 1],
};
const PRESS = ['Space', 'Enter'];

export const createInput = surface => {
  const keys = new Set(),
    taps = [];
  let pointer = null,
    dragX = 0,
    began = 0,
    from = [0, 0],
    here = [0, 0],
    moved = 0;

  const release = () => {
    pointer = null;
    keys.clear();
    dragX = 0;
  };

  const onDown = event => {
    if (pointer !== null || event.button > 0) return;
    pointer = event.pointerId;
    surface.setPointerCapture?.(pointer);
    from = [event.clientX, event.clientY];
    here = [...from];
    began = performance.now();
    moved = 0;
  };

  const onMove = event => {
    if (event.pointerId !== pointer) return;
    const x = event.clientX,
      y = event.clientY;
    dragX += x - here[0];
    here = [x, y];
    const dx = x - from[0],
      dy = y - from[1],
      far = Math.hypot(dx, dy);
    moved = Math.max(moved, far);
    if (far > REACH) from = [x - (dx / far) * REACH, y - (dy / far) * REACH];
  };

  const onUp = event => {
    if (event.pointerId !== pointer) return;
    pointer = null;
    if (performance.now() - began < TAP_TIME && moved < TAP_MOVE) taps.forEach(call => call());
  };

  const onKey = event => {
    if (event.target.closest?.('button, a, input') && PRESS.includes(event.code)) return;
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    if (!MOVE[event.code] && !PRESS.includes(event.code)) return;
    event.preventDefault();
    if (event.repeat) return;
    keys.add(event.code);
    if (PRESS.includes(event.code)) taps.forEach(call => call());
  };

  const onKeyUp = event => keys.delete(event.code);
  const stop = event => event.preventDefault();

  surface.addEventListener('pointerdown', onDown);
  surface.addEventListener('pointermove', onMove);
  surface.addEventListener('pointerup', onUp);
  surface.addEventListener('pointercancel', onUp);
  surface.addEventListener('contextmenu', stop);
  addEventListener('keydown', onKey);
  addEventListener('keyup', onKeyUp);
  addEventListener('blur', release);

  return {
    release,
    onTap: call => taps.push(call),
    get down() {
      return pointer !== null;
    },
    get dragging() {
      return pointer !== null && moved >= TAP_MOVE;
    },
    get press() {
      return pointer !== null || PRESS.some(key => keys.has(key));
    },
    get keys() {
      let x = 0,
        y = 0;
      for (const key of keys) {
        x += MOVE[key]?.[0] ?? 0;
        y += MOVE[key]?.[1] ?? 0;
      }
      return [Math.sign(x), Math.sign(y)];
    },
    get stick() {
      const [kx, ky] = this.keys;
      if (kx || ky) return [kx / Math.hypot(kx, ky), ky / Math.hypot(kx, ky)];
      if (!this.dragging) return [0, 0];
      const dx = here[0] - from[0],
        dy = here[1] - from[1],
        far = Math.hypot(dx, dy);
      if (far < 8) return [0, 0];
      const force = Math.min(1, far / 40);
      return [(dx / far) * force, (dy / far) * force];
    },
    takeDrag: () => {
      const taken = dragX;
      dragX = 0;
      return taken;
    },
    destroy: () => {
      removeEventListener('keydown', onKey);
      removeEventListener('keyup', onKeyUp);
      removeEventListener('blur', release);
    },
  };
};
