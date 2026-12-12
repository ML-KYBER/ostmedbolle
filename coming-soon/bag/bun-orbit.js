const AUTO_SECONDS = 8;
const AUTO_SPEED = 0.3;
const EASE_SECONDS = 1.5;
const POLAR_RANGE = [0.3, 1.45];
const DISTANCE_RANGE = [6, 16];
const DRAG_SPEED = 0.008;
const KEY_TURN = 0.2;
const DAMPING = 5;
const ZOOM_SMOOTH = 8;
const EPSILON = 0.0005;

const clamp = (value, [min, max]) => Math.min(max, Math.max(min, value));

export const createOrbit = ({ element, camera, target, onChange, reduced }) => {
  const state = {
    azimuth: 0.35,
    polar: 0.95,
    distance: 9,
    wantedDistance: 9,
    velocity: 0,
    auto: reduced ? 0 : AUTO_SECONDS,
  };
  const pointers = new Map();
  let pinchStart = null;

  const place = () => {
    const sin = Math.sin(state.polar);
    camera.position.set(
      target.x + state.distance * sin * Math.sin(state.azimuth),
      target.y + state.distance * Math.cos(state.polar),
      target.z + state.distance * sin * Math.cos(state.azimuth),
    );
    camera.lookAt(target);
  };

  const wake = () => {
    state.auto = reduced ? 0 : AUTO_SECONDS;
    onChange();
  };

  const spread = () => {
    const [a, b] = [...pointers.values()];
    return Math.hypot(a.x - b.x, a.y - b.y);
  };

  element.addEventListener('pointerdown', event => {
    element.setPointerCapture(event.pointerId);
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    state.auto = 0;
    state.velocity = 0;
    if (pointers.size === 2) pinchStart = { gap: spread(), distance: state.wantedDistance };
    onChange();
  });
  element.addEventListener('pointermove', event => {
    const last = pointers.get(event.pointerId);
    if (!last) return;
    const dx = event.clientX - last.x;
    const dy = event.clientY - last.y;
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (pointers.size === 2 && pinchStart) {
      state.wantedDistance = clamp(
        pinchStart.distance * (pinchStart.gap / spread()),
        DISTANCE_RANGE,
      );
    } else if (pointers.size === 1) {
      state.azimuth -= dx * DRAG_SPEED;
      state.velocity = -dx * DRAG_SPEED * 30;
      if (event.pointerType !== 'touch')
        state.polar = clamp(state.polar - dy * DRAG_SPEED, POLAR_RANGE);
    }
    onChange();
  });
  const release = event => {
    if (!pointers.delete(event.pointerId)) return;
    pinchStart = null;
    if (!pointers.size) wake();
  };
  element.addEventListener('pointerup', release);
  element.addEventListener('pointercancel', release);
  element.addEventListener(
    'wheel',
    event => {
      event.preventDefault();
      state.wantedDistance = clamp(
        state.wantedDistance * Math.exp(event.deltaY * 0.0012),
        DISTANCE_RANGE,
      );
      wake();
    },
    { passive: false },
  );
  element.addEventListener('keydown', event => {
    const moves = {
      ArrowLeft: () => (state.azimuth -= KEY_TURN),
      ArrowRight: () => (state.azimuth += KEY_TURN),
      ArrowUp: () => (state.polar = clamp(state.polar - KEY_TURN, POLAR_RANGE)),
      ArrowDown: () => (state.polar = clamp(state.polar + KEY_TURN, POLAR_RANGE)),
      '+': () => (state.wantedDistance = clamp(state.wantedDistance - 1, DISTANCE_RANGE)),
      '-': () => (state.wantedDistance = clamp(state.wantedDistance + 1, DISTANCE_RANGE)),
    };
    if (!moves[event.key]) return;
    event.preventDefault();
    moves[event.key]();
    wake();
  });

  place();

  return {
    wake,
    place,
    step: dt => {
      let busy = pointers.size > 0;
      if (!pointers.size) {
        if (state.auto > 0) {
          state.auto = Math.max(0, state.auto - dt);
          const ease = Math.min(1, state.auto / EASE_SECONDS);
          state.azimuth += AUTO_SPEED * ease * dt;
          busy = true;
        }
        if (Math.abs(state.velocity) > EPSILON) {
          state.azimuth += state.velocity * dt;
          state.velocity *= Math.exp(-DAMPING * dt);
          busy = true;
        }
      }
      const gap = state.wantedDistance - state.distance;
      if (Math.abs(gap) > EPSILON) {
        state.distance += gap * Math.min(1, ZOOM_SMOOTH * dt);
        busy = true;
      }
      place();
      return busy;
    },
  };
};
