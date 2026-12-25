export const linear = t => t;
export const smooth = t => t * t * (3 - 2 * t);
export const outCubic = t => 1 - (1 - t) ** 3;
export const inQuad = t => t * t;

export const createMotion = (stage, still) => {
  const jobs = new Set();
  let frame = 0;
  let last = 0;
  let ticking = false;

  const tick = now => {
    frame = 0;
    ticking = true;
    const dt = Math.min(0.05, (now - last) / 1000 || 0.016);
    last = now;
    for (const job of [...jobs]) if (job(dt, now) === false) jobs.delete(job);
    ticking = false;
    stage.wake();
    if (jobs.size) frame = requestAnimationFrame(tick);
  };

  const run = job => {
    jobs.add(job);
    if (!frame && !ticking) {
      last = performance.now();
      frame = requestAnimationFrame(tick);
    }
    return () => jobs.delete(job);
  };

  const tween = (seconds, apply, { ease = smooth, done } = {}) => {
    if (still || seconds <= 0) {
      apply(1);
      stage.wake();
      done?.();
      return () => {};
    }
    let clock = 0;
    const stop = run(dt => {
      clock += dt;
      const part = Math.min(1, clock / seconds);
      apply(ease(part));
      if (part >= 1) {
        stop();
        done?.();
        return false;
      }
      return true;
    });
    return stop;
  };

  return {
    run,
    tween,
    still,
    dispose: () => {
      jobs.clear();
      cancelAnimationFrame(frame);
      frame = 0;
    },
  };
};
