const IDLE_MS = 20000;
const IDLE_FRAME_MS = 66;

export const FIRST_STEP = 0.016;

export const createLoop = ({ state, travel, look, still, advance, draw }) => {
  let frameId = 0;
  let last = 0;
  let lastIdle = 0;
  let activeUntil = 0;

  const isActive = time => !still && time < activeUntil;
  const isBusy = time => travel.isGoing() || look.isWalking(time) || !look.isCalm(time);

  function kick() {
    if (frameId || document.hidden) return;
    last = performance.now();
    frameId = requestAnimationFrame(tick);
  }

  function tick(time) {
    frameId = 0;
    const dt = Math.min(0.05, (time - last) / 1000) || FIRST_STEP;
    last = time;
    if (!state.locked) advance(time, dt);
    const isIdle = !travel.isGoing() && look.hasRested(time);
    if (!state.ready || (isIdle && time - lastIdle < IDLE_FRAME_MS)) {
      if (travel.isGoing() || look.hasMood() || isActive(time)) kick();
      return;
    }
    if (isIdle) lastIdle = time;
    draw(time, dt);
    if (isBusy(time) || (!state.locked && isActive(time))) kick();
  }

  const stayActive = time => {
    activeUntil = time + IDLE_MS;
  };

  return { kick, stayActive };
};
