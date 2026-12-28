import { angleTo } from './motion.js';

const QUARTER = Math.PI / 2;

/**
 * The two ways round the boat from where the camera stands to the side of a berth, the shorter one
 * first. It goes round before it nears when it is on the far side of the boat.
 */
export const waysRound = (berth, from) => {
  const by = angleTo(berth.heading + QUARTER, from);
  return [by, by - Math.sign(by) * QUARTER * 4].map(way => {
    const early = 1 + 1.4 * Math.max(0, Math.abs(way) / QUARTER - 1);
    return share => berth.heading + way * share ** early + QUARTER * share;
  });
};
