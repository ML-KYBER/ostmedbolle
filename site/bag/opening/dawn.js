export const STEP_DAWN = [0, 0.14, 0.3, 0.46, 0.6, 0.72, 0.84];
export const PLATE_DAWN = 1;

const ease = t => t * t * (3 - 2 * t);

export const createDawn = (apply, still) => {
  let value = 0,
    frame = 0;

  const jump = target => {
    cancelAnimationFrame(frame);
    value = target;
    apply(value);
  };

  const to = (target, ms = 900) => {
    cancelAnimationFrame(frame);
    if (still || ms <= 0) return jump(target);
    const from = apply.level ?? value,
      start = performance.now();
    const tick = now => {
      const part = Math.min(1, (now - start) / ms);
      value = from + (target - from) * ease(part);
      apply(value);
      if (part < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
  };

  return {
    to,
    jump,
    get value() {
      return value;
    },
  };
};
