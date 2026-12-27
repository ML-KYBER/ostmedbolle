import { smooth } from '../../assets/js/core/easing.js';
import { RANGES } from '../bake/options.js';

const DOUGH = 0;
const STEP_DAWN = [0, 0, 0.3, 0.46, 0.6, 0.72, 0.84];
const PROVED_LONGEST = 0.46;
export const PLATE_DAWN = 1;

/** The night passes while the dough proves: `share` is the part of the longest time. */
export const provingDawn = share => PROVED_LONGEST * share;

/** How light it is at a step. After a long proving it does not get darker again. */
export const stepDawn = (index, hours) =>
  index === DOUGH ? 0 : Math.max(STEP_DAWN[index], provingDawn(hours / RANGES.proof.max));

export const createDawn = (apply, still) => {
  let value = 0;
  let frame = 0;

  const jump = target => {
    cancelAnimationFrame(frame);
    value = target;
    apply(value);
  };

  const to = (target, ms = 900) => {
    cancelAnimationFrame(frame);
    if (still || ms <= 0) return jump(target);
    const from = value;
    const start = performance.now();
    const tick = now => {
      const part = Math.min(1, (now - start) / ms);
      value = from + (target - from) * smooth(part);
      apply(value);
      if (part < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
  };

  return { to, jump };
};
