export const RATIOS = [2, 1.7, 1.4, 1.15, 1];
const LAST = RATIOS.length - 1;
const SLOW_MS = 21;
const FAST_SAMPLES = 6;
const SAME = 0.1;

/** Which of the ratios to draw with, from the mean time of a frame in one sample after another. */
export const createSharpness = () => {
  let step = 0;
  let fast = 0;
  let wait = FAST_SAMPLES;
  let before = 0;
  let pace = 0;

  const goDown = mean => {
    if (step < LAST) {
      before ||= mean;
      step += 1;
      return;
    }
    // Fewer pixels gave no more frames, so it is the browser that holds them back: sharp again.
    if (before && mean > before * (1 - SAME)) {
      step = 0;
      pace = mean;
    }
    before = 0;
  };

  const tryUp = () => {
    if (!step) return;
    fast += 1;
    if (fast < wait) return;
    step -= 1;
    fast = 0;
    wait *= 2;
  };

  return mean => {
    if (mean < SLOW_MS) {
      before = pace = 0;
      tryUp();
    } else {
      fast = 0;
      if (!pace || mean > pace * (1 + SAME)) goDown(mean);
    }
    return RATIOS[step];
  };
};
