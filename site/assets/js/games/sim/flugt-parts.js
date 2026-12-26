import { STEP, TAU } from './core.js';
import { REACH, RUN, RUNNER, SIZES, runAir } from './flugt-world.js';

const OPENING = [3.4, 3.2, 2.95, 2.7];
const SPACING = [1.45, 1.3, 1.2, 1.1];

const slice = (x, y) => ({ k: 'slice', x, y, taken: false, missed: false });

function flightOf(hold) {
  const body = { y: 0, vy: RUN.jump, rise: 0 };
  const points = [];
  for (let i = 1; body.y >= 0 && i < 400; i++) {
    runAir(body, i <= hold, false);
    if (body.y > 0) points.push([i * STEP, body.y]);
  }
  let top = 0;
  for (let i = 1; i < points.length; i++) if (points[i][1] > points[top][1]) top = i;
  return { points, top, air: (points.length + 1) * STEP };
}

const FLIGHTS = { tap: flightOf(14), mid: flightOf(29), full: flightOf(120) };

const climbIn = time => Math.max(0, 4.5 * (time - 0.1));

const sinkIn = time =>
  time < 0.5 ? Math.max(0, 15 * time * time - 4 * time) : 1.75 + 11 * (time - 0.5);

export function createParts(ctx) {
  const { random, speed } = ctx;
  const between = (min, max) => min + random() * (max - min);
  const full = FLIGHTS.full.air * speed;
  return {
    speed,
    between,
    full,
    slice,
    after: extra => full + speed * (0.45 + extra * random()),
    bat(meet, y) {
      const vx = between(1, ctx.lake ? 2 : 3);
      return {
        k: 'bat',
        x: meet + (12 * vx) / (speed + vx),
        y,
        vx,
        amp: between(0.05, 0.1),
        period: between(0.5, 0.9),
        phase: between(0, TAU),
        t0: -1,
      };
    },
    hop(apex, kind, count, lift) {
      const { points, top } = FLIGHTS[kind];
      const spread = Math.floor(points.length * (count > 2 ? 0.26 : 0.17));
      const offsets = [[0], [-spread, spread], [-spread, 0, spread]][count - 1];
      return offsets.map(offset => {
        const point = points[Math.max(0, Math.min(points.length - 1, top + offset))];
        return slice(apex + (point[0] - points[top][0]) * speed, point[1] + RUNNER.h / 2 + lift);
      });
    },
  };
}

const lantern = (between, x, bottom, swing) => ({
  k: 'lantern',
  x,
  top: REACH.roof,
  len: REACH.roof - bottom - SIZES.lantern / 2,
  amp: between(0.3, swing),
  period: between(1.6, 2.4),
  phase: between(0, TAU),
});

export function createLakeParts(ctx, zone) {
  const parts = createParts({ ...ctx, lake: true });
  const { between, speed } = parts;
  const opening = OPENING[zone];
  const nextLane = (from, distance, bias) => {
    if (ctx.easy) return Math.max(3.6, Math.min(5.2, from + between(-0.6, 0.6)));
    const time = Math.min(
      (distance - SIZES.gap * 0.8 - RUNNER.w) / speed,
      (REACH.ahead - 0.25 * speed) / speed,
    );
    if (time <= 0) return from;
    let low = Math.max(2.5, from - (sinkIn(time) * 2) / 3);
    let high = Math.min(8.5, from + (climbIn(time) * 2) / 3);
    if (bias > 0) low = Math.max(low, Math.min(high, from));
    if (bias < 0) high = Math.min(high, Math.max(low, from));
    return between(low, high);
  };
  return {
    ...parts,
    opening,
    space: SPACING[zone] * speed,
    gap: (x, lane) => ({
      k: 'gap',
      x,
      w: SIZES.gap,
      lo: lane - opening / 2,
      hi: lane + opening / 2,
    }),
    lantern: (x, bottom, swing) => lantern(between, x, bottom, swing),
    nextLane,
  };
}
