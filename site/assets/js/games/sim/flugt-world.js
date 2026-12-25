import { STEP } from './core.js';

export const RUNNER = { w: 0.56, h: 0.82 };
export const REACH = { ahead: 9, behind: 2, roof: 11, floor: -1.5 };
export const ZONES = [0, 400, 900, 1500];
export const SIZES = {
  small: [0.7, 0.6],
  wide: [1.5, 0.6],
  tall: [0.7, 1.5],
  bat: [0.8, 0.45],
  gap: 1.1,
  lantern: 0.7,
  slice: 0.5,
};
export const RUN = {
  jump: 15.3,
  rise: 45,
  fall: 72,
  cap: 5,
  hold: 14,
  buffer: 29,
  coyote: 19,
  pit: 0.9,
};
export const FLY = {
  geyser: 12.5,
  puff: 8.5,
  gravity: 30,
  fall: 11,
  dive: 1.8,
  roof: 10.4,
  fondue: 0.15,
};

const ACCEL = 7 / 120;

export const speedAt = metres => Math.min(14, Math.sqrt(49 + 2 * ACCEL * Math.max(0, metres)));

export const zoneAt = metres => {
  if (metres >= ZONES[3]) return 3;
  if (metres >= ZONES[2]) return 2;
  return metres >= ZONES[1] ? 1 : 0;
};

export function runAir(body, held, dive) {
  body.rise++;
  if (dive && body.vy > 0) body.vy = 0;
  if (!held && body.rise > RUN.hold && body.vy > RUN.cap) body.vy = RUN.cap;
  body.vy -= (body.vy > 0 ? RUN.rise : RUN.fall) * (dive ? 2 : 1) * STEP;
  body.y += body.vy * STEP;
}
