const LONGEST_STEP = 0.05;

export const createLoop = (root, step) => {
  let frame = 0;
  let last = 0;
  let isAsleep = false;

  const tick = now => {
    frame = 0;
    if (isAsleep) return;
    const dt = Math.min(LONGEST_STEP, (now - last) / 1000 || 0.016);
    last = now;
    const isMoving = step(dt);
    root.dataset.loop = isMoving ? 'running' : 'idle';
    if (isMoving) frame = requestAnimationFrame(tick);
  };

  const wake = () => {
    if (frame || isAsleep) return;
    last = performance.now();
    frame = requestAnimationFrame(tick);
  };

  return {
    get isAsleep() {
      return isAsleep;
    },
    wake,
    sleep: () => {
      isAsleep = true;
      cancelAnimationFrame(frame);
      frame = 0;
    },
    resume: () => {
      isAsleep = false;
      wake();
    },
  };
};
