import { STEP, TAU, cos, sin } from './core.js';
import { REACH, RUNNER, SIZES } from './flugt-world.js';

export const HALF = RUNNER.w / 2;
export const SHRINK = 0.1;

const TIP = 0.15;
const BAT_HALF = [(SIZES.bat[0] / 2) * 0.8, (SIZES.bat[1] / 2) * 0.8];
const LANTERN_HALF = (SIZES.lantern / 2) * 0.8;

export function batAt(item, tick) {
  const moved = item.t0 < 0 ? 0 : (tick - item.t0) * STEP * item.vx;
  return {
    x: item.x - moved,
    y: item.y + item.amp * sin((TAU * tick * STEP) / item.period + item.phase),
  };
}

export function lanternAt(item, tick) {
  const angle = item.amp * sin((TAU * tick * STEP) / item.period + item.phase);
  return { x: item.x + item.len * sin(angle), y: item.top - item.len * cos(angle), angle };
}

function boxGap(game, left, right, bottom, top) {
  const back = game.x - HALF;
  const front = game.x + HALF;
  const feet = game.y;
  const head = game.y + RUNNER.h;
  if (left < front && right > back && bottom < head && top > feet) return -1;
  const dx = Math.max(left - front, back - right, 0);
  const dy = Math.max(bottom - head, feet - top, 0);
  return Math.sqrt(dx * dx + dy * dy);
}

export function reachOf(item, tick) {
  if (item.k === 'bat') {
    const { x, y } = batAt(item, tick);
    return [x - BAT_HALF[0], x + BAT_HALF[0], y];
  }
  if (item.k === 'lantern') {
    const { x, y } = lanternAt(item, tick);
    return [x - LANTERN_HALF, x + LANTERN_HALF, y];
  }
  const margin = item.w * SHRINK;
  return [item.x + margin, item.x + item.w - margin, 0];
}

export function clearance(game, item, edges) {
  const [left, right, y] = edges;
  if (item.k === 'rock') return boxGap(game, left, right, -1, item.h * (1 - 2 * SHRINK));
  if (item.k === 'bat') return boxGap(game, left, right, y - BAT_HALF[1], y + BAT_HALF[1]);
  if (item.k === 'lantern') return boxGap(game, left, right, y - LANTERN_HALF, y + LANTERN_HALF);
  return Math.min(
    boxGap(game, left, right, REACH.floor, item.lo - TIP),
    boxGap(game, left, right, item.hi + TIP, REACH.roof + 1),
  );
}

export const farEnd = (item, tick) => {
  if (item.k === 'bat') return batAt(item, tick).x + 1;
  if (item.k === 'lantern') return item.x + item.len + 1;
  if (item.k === 'slice') return item.x + 1;
  return item.x + item.w;
};
