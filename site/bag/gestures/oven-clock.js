import { RANGES } from '../bake/options.js';
import { browning } from '../bake/rules.js';
import { heatShare } from './oven-dial.js';

const MINUTES_PER_SECOND = 4;
const BLACK = 2.2;

export const createOvenClock = ({ ctx, motion, labels, set }) => {
  let stop = null;
  let hasSmoked = false;
  let isRunning = false;

  const blackness = () => Math.min(1, browning(ctx.bake) / BLACK);

  const show = () => labels.minutes(ctx.bake.minutes, isRunning);

  const passTo = minutes => {
    set({ minutes });
    show();
    ctx.cue('bake-tick', blackness());
    if (hasSmoked || browning(ctx.bake) < BLACK) return;
    hasSmoked = true;
    ctx.cue('oven-smoke', 1);
  };

  return {
    show,
    start: () => {
      let clock = ctx.bake.minutes;
      isRunning = true;
      hasSmoked = false;
      ctx.cue('bake-start', heatShare(ctx.bake.temp));
      show();
      stop = motion.run(dt => {
        clock = Math.min(RANGES.minutes.max, clock + dt * MINUTES_PER_SECOND);
        const minutes = Math.floor(clock);
        if (minutes !== ctx.bake.minutes) passTo(minutes);
      });
    },
    stop: () => {
      stop();
      isRunning = false;
      ctx.cue('bake-stop', blackness());
    },
  };
};
