import * as THREE from '../assets/three/three.module.min.js';

const MIN_DISTANCE = 3;
const MAX_DISTANCE = 700;
const MIN_PHI = 0.12;
const MAX_PHI = Math.PI - 0.12;
const OVERVIEW_PHI = 1.15;
const PORTRAIT_PHI = 0.55;
const OVERVIEW_THETA = Math.PI / 2;
const EASE_RATE = 3.2;
const TAP_PIXELS = 7;
const TAP_MS = 450;
const KEY_TURN = 0.12;
const MAX_PAN = 260;
const SETTLE = 0.0004;
const SUNWARD = Math.PI - 0.8;

const clamp = (value, low, high) => Math.min(high, Math.max(low, value));
const wrapAngle = angle => Math.atan2(Math.sin(angle), Math.cos(angle));

export const createCameraControls = ({
  camera,
  element,
  still,
  onTap,
  onMove,
  onTouch,
  ignoreKeys = '',
}) => {
  const state = {
      target: new THREE.Vector3(),
      theta: OVERVIEW_THETA,
      phi: OVERVIEW_PHI,
      distance: 150,
    },
    goal = { target: new THREE.Vector3(), theta: OVERVIEW_THETA, phi: OVERVIEW_PHI, distance: 150 },
    pointers = new Map(),
    followed = new THREE.Vector3(),
    delta = new THREE.Vector3(),
    pan = new THREE.Vector3();
  let following = false,
    pinchSpan = 0,
    down = null;

  const place = () => {
    const sin = Math.sin(state.phi);
    camera.position.set(
      state.target.x + state.distance * sin * Math.cos(state.theta),
      state.target.y + state.distance * Math.cos(state.phi),
      state.target.z + state.distance * sin * Math.sin(state.theta),
    );
    camera.lookAt(state.target);
  };

  const turn = (dTheta, dPhi) => {
    goal.theta += dTheta;
    goal.phi = clamp(goal.phi + dPhi, MIN_PHI, MAX_PHI);
    onMove?.();
  };

  const zoom = factor => {
    goal.distance = clamp(goal.distance * factor, MIN_DISTANCE, MAX_DISTANCE);
    onMove?.();
  };

  const pairOf = () => {
    const [a, b] = [...pointers.values()];
    return {
      span: Math.hypot(a.x - b.x, a.y - b.y),
      x: (a.x + b.x) / 2,
      y: (a.y + b.y) / 2,
    };
  };

  const panBy = (dx, dy) => {
    const unit =
      (2 * state.distance * Math.tan((camera.fov * Math.PI) / 360)) / element.clientHeight;
    pan.set(-dx * unit, dy * unit, 0).applyQuaternion(camera.quaternion);
    goal.target.add(pan);
    state.target.add(pan);
    if (goal.target.length() > MAX_PAN) goal.target.setLength(MAX_PAN);
    if (state.target.length() > MAX_PAN) state.target.setLength(MAX_PAN);
    onMove?.();
  };

  element.addEventListener('pointerdown', event => {
    element.setPointerCapture(event.pointerId);
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    down = pointers.size === 1 ? { x: event.clientX, y: event.clientY, at: event.timeStamp } : null;
    if (pointers.size === 2) pinchSpan = pairOf().span;
    onTouch?.();
  });

  element.addEventListener('pointermove', event => {
    const last = pointers.get(event.pointerId);
    if (!last) return;
    const dx = event.clientX - last.x,
      dy = event.clientY - last.y,
      before = pointers.size === 2 ? pairOf() : null;
    last.x = event.clientX;
    last.y = event.clientY;
    if (pointers.size === 1) {
      turn(-dx * 0.006, -dy * 0.006);
    } else if (before) {
      const now = pairOf();
      if (pinchSpan > 0 && now.span > 0) zoom(pinchSpan / now.span);
      panBy(now.x - before.x, now.y - before.y);
      pinchSpan = now.span;
    }
  });

  const release = event => {
    if (!pointers.has(event.pointerId)) return;
    pointers.delete(event.pointerId);
    pinchSpan = 0;
    if (
      event.type === 'pointerup' &&
      down &&
      event.timeStamp - down.at < TAP_MS &&
      Math.hypot(event.clientX - down.x, event.clientY - down.y) < TAP_PIXELS
    ) {
      const box = element.getBoundingClientRect();
      onTap(event.clientX - box.left, event.clientY - box.top);
    }
    down = null;
  };
  element.addEventListener('pointerup', release);
  element.addEventListener('pointercancel', release);

  element.addEventListener(
    'wheel',
    event => {
      event.preventDefault();
      zoom(Math.exp(clamp(event.deltaY, -120, 120) * 0.0014));
    },
    { passive: false },
  );

  addEventListener('keydown', event => {
    if (event.target.closest?.(ignoreKeys) || event.altKey || event.ctrlKey || event.metaKey)
      return;
    const keys = {
      ArrowLeft: () => turn(-KEY_TURN, 0),
      ArrowRight: () => turn(KEY_TURN, 0),
      ArrowUp: () => turn(0, -KEY_TURN),
      ArrowDown: () => turn(0, KEY_TURN),
      '+': () => zoom(0.85),
      '=': () => zoom(0.85),
      '-': () => zoom(1.18),
    };
    if (!keys[event.key]) return;
    event.preventDefault();
    keys[event.key]();
  });

  const flyTo = (point, distance) => {
    goal.target.copy(point);
    followed.copy(point);
    following = true;
    goal.distance = clamp(distance, MIN_DISTANCE, MAX_DISTANCE);
    goal.phi = 1.25;
    goal.theta = state.theta + wrapAngle(Math.atan2(point.z, point.x) + SUNWARD - state.theta);
    if (still) snap();
  };

  const follow = point => {
    if (!following) return;
    delta.copy(point).sub(followed);
    followed.copy(point);
    goal.target.add(delta);
    state.target.add(delta);
  };

  const stopFollowing = () => {
    following = false;
  };

  const overviewPhi = portrait => (portrait ? PORTRAIT_PHI : OVERVIEW_PHI);

  const overview = (distance, portrait) => {
    stopFollowing();
    goal.target.set(0, 0, 0);
    goal.distance = clamp(distance, MIN_DISTANCE, MAX_DISTANCE);
    goal.phi = overviewPhi(portrait);
    goal.theta = state.theta + wrapAngle(OVERVIEW_THETA - state.theta);
    if (still) snap();
  };

  const snapshot = () => ({
    target: goal.target.clone(),
    theta: goal.theta,
    phi: goal.phi,
    distance: goal.distance,
  });

  const restore = view => {
    stopFollowing();
    goal.target.copy(view.target);
    goal.theta = state.theta + wrapAngle(view.theta - state.theta);
    goal.phi = view.phi;
    goal.distance = view.distance;
    if (still) snap();
  };

  const snap = () => {
    state.target.copy(goal.target);
    state.theta = goal.theta;
    state.phi = goal.phi;
    state.distance = goal.distance;
  };

  const start = (distance, portrait) => {
    goal.distance = distance;
    goal.phi = overviewPhi(portrait);
    state.distance = still ? distance : distance * 1.9;
    state.theta = still ? OVERVIEW_THETA : OVERVIEW_THETA + 0.9;
    state.phi = still ? goal.phi : 0.8;
    place();
  };

  const moving = () =>
    state.target.distanceToSquared(goal.target) > 1e-4 ||
    Math.abs(goal.theta - state.theta) > SETTLE ||
    Math.abs(goal.phi - state.phi) > SETTLE ||
    Math.abs(Math.log(goal.distance / state.distance)) > SETTLE;

  const update = dt => {
    if (!moving()) return place();
    const mix = still ? 1 : 1 - Math.exp(-dt * EASE_RATE);
    state.target.lerp(goal.target, mix);
    state.theta += (goal.theta - state.theta) * mix;
    state.phi += (goal.phi - state.phi) * mix;
    state.distance = Math.exp(
      Math.log(state.distance) + (Math.log(goal.distance) - Math.log(state.distance)) * mix,
    );
    place();
  };

  return {
    start,
    update,
    moving,
    flyTo,
    follow,
    stopFollowing,
    overview,
    snapshot,
    restore,
    turn,
    zoom,
    state,
    goal,
  };
};
