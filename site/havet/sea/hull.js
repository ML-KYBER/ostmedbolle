import { clamp } from '../../assets/js/core/numbers.js';

const LONG = 1.7;
const BEAM = 0.85;

/** How far the boat reaches from its middle in a direction: further at the bow than at the side. */
export const reachOf = (heading, nx, nz) => {
  const along = nx * Math.sin(heading) + nz * Math.cos(heading);
  const across = nx * Math.cos(heading) - nz * Math.sin(heading);
  return Math.hypot(along * LONG, across * BEAM);
};

/** The way from an obstacle to a spot. An obstacle is a line with a radius round it. */
export const awayFrom = ({ ax, az, bx, bz, radius }, x, z) => {
  const dx = bx - ax;
  const dz = bz - az;
  const share = clamp(((x - ax) * dx + (z - az) * dz) / Math.max(0.01, dx * dx + dz * dz));
  const ox = x - ax - dx * share;
  const oz = z - az - dz * share;
  const far = Math.hypot(ox, oz) || 0.001;
  return { nx: ox / far, nz: oz / far, away: far - radius };
};
