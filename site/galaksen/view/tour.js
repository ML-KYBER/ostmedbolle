import { parts } from './parts.js';

const SECONDS_PER_PLANET = 6;

export const createTour = ({ order, select, nudge }) => {
  const state = { running: false, paused: false, step: 0, clock: 0 };

  const showButton = (text, isPressed) => {
    parts.tourButton.textContent = text;
    parts.tourButton.setAttribute('aria-pressed', String(isPressed));
  };

  const stop = () => {
    state.running = false;
    state.paused = false;
    showButton('Rundtur', false);
  };

  const pause = () => {
    if (!state.running) return;
    state.running = false;
    state.paused = true;
    showButton('Fortsæt', false);
  };

  const start = () => {
    state.running = true;
    nudge();
    if (!state.paused) state.step = 0;
    state.paused = false;
    state.clock = 0;
    showButton('Stop', true);
    select(order[state.step]);
  };

  const advance = elapsed => {
    if (!state.running) return;
    state.clock += Math.min(1, elapsed);
    if (state.clock < SECONDS_PER_PLANET) return;
    state.clock = 0;
    state.step = (state.step + 1) % order.length;
    select(order[state.step]);
  };

  return {
    stop,
    pause,
    advance,
    toggle: () => (state.running ? stop() : start()),
    isRunning: () => state.running,
  };
};
