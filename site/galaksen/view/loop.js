import { parts } from './parts.js';

const MAX_STEP = 0.12;
const IDLE_MS = 12000;
const WAKE_FRAMES = 3;
const PUBLISH_EVERY = 15;

export const createLoop = ({ still, isTouring, draw, isMoving, distance }) => {
  const powerSave = matchMedia('(pointer: coarse)').matches;
  const state = { id: 0, count: 0, pending: 0, last: 0, lastInput: performance.now(), lost: false };

  const publish = () => {
    parts.wrap.dataset.loeb = state.id ? 'ja' : 'nej';
    parts.wrap.dataset.billeder = String(state.count);
    parts.wrap.dataset.afstand = distance().toFixed(1);
  };

  const isOrbiting = now =>
    !still && !(powerSave && !isTouring() && now - state.lastInput > IDLE_MS);

  const frame = now => {
    state.id = 0;
    state.pending = Math.max(0, state.pending - 1);
    const elapsed = (now - state.last) / 1000;
    const orbit = isOrbiting(now);
    state.last = now;
    draw(elapsed, Math.min(MAX_STEP, elapsed), orbit);
    state.count += 1;
    const goesOn = orbit || isTouring() || state.pending > 0 || isMoving();
    if (goesOn && !state.id) state.id = requestAnimationFrame(frame);
    if (!state.id || state.count % PUBLISH_EVERY === 0) publish();
  };

  const run = () => {
    cancelAnimationFrame(state.id);
    state.last = performance.now();
    state.pending = WAKE_FRAMES;
    state.id = requestAnimationFrame(frame);
    parts.wrap.dataset.loeb = 'ja';
  };

  const wake = () => {
    state.pending = WAKE_FRAMES;
    if (!state.id && !document.hidden && !state.lost) run();
  };

  const nudge = () => {
    state.lastInput = performance.now();
    wake();
  };

  const stop = () => {
    cancelAnimationFrame(state.id);
    state.id = 0;
    publish();
  };

  const setLost = lost => {
    state.lost = lost;
  };

  return { run, wake, nudge, stop, setLost };
};
