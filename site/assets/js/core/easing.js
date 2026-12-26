import { clamp } from './numbers.js';

// A curve takes the share of the time that has passed and gives the share of the way that is done.

export const smooth = share => share * share * (3 - 2 * share);

/** Even softer at both ends. */
export const smoother = share => share * share * share * (share * (share * 6 - 15) + 10);

export const easeOut = share => 1 - (1 - share) ** 3;

export const smoothstep = (from, to, value) => smooth(clamp((value - from) / (to - from)));
