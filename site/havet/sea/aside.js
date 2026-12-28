import { clamp } from '../../assets/js/core/numbers.js';
import { ease } from './easing.js';
import { angleTo } from './motion.js';

const AROUND = 40;
const STEP = (Math.PI * 2) / AROUND;
const ROOM = [
  { part: 1, needs: 2.4 },
  { part: 0.7, needs: 1.9 },
  { part: 0.4, needs: 1.4 },
];
const OVER_LAND = 5;
const LAZY = 0.4;
const PACE = { away: 2.6, back: 1.4 };

const signed = index => (index > AROUND / 2 ? index - AROUND : index) * STEP;

/**
 * Keeps the camera over the water. With land behind the boat it goes round the boat to where
 * there is water behind it, no further than it must and never across the land.
 */
export const createAside = shore => {
  const ring = new Float32Array(AROUND);
  let off = 0;
  let pace = 0;
  let hold = 0;
  let last = 0;

  const spareAt = (boat, turn, reach) => {
    let least = Infinity;
    for (const { part, needs } of ROOM) {
      const far = reach * part;
      const depth = shore.at(boat.x + Math.sin(turn) * far, boat.z + Math.cos(turn) * far);
      least = Math.min(least, depth - needs);
    }
    return least;
  };

  /** The way to the best place to stand: near its own, and not far or over land to get there. */
  const wayTo = limit => {
    const here = Math.round(off / STEP);
    let best = { worth: Infinity, index: 0, by: 0 };
    for (const way of [1, -1]) {
      let cost = 0;
      for (let n = 0; n < AROUND; n++) {
        const index = (here + way * n + AROUND * 2) % AROUND;
        const open = ring[index] > limit;
        const worth = Math.abs(signed(index)) + cost * LAZY;
        if (open && worth < best.worth) best = { worth, index, by: (here + way * n) * STEP - off };
        cost += open ? STEP : STEP * OVER_LAND;
      }
    }
    return best;
  };

  /** Land ends between two of the directions looked in, so it halves its way to the edge. */
  const toEdge = (index, limit, spare) => {
    const by = signed(index);
    const home = -Math.sign(by) * STEP;
    if (!home || ring[(index + Math.sign(home) + AROUND) % AROUND] > limit) return 0;
    let open = 0;
    let shut = home;
    for (let i = 0; i < 4; i++) {
      const middle = (open + shut) / 2;
      if (spare(by + middle) > limit) open = middle;
      else shut = middle;
    }
    return open;
  };

  return {
    get off() {
      return off;
    },
    /** `turn` is the way from the boat to where the camera would be, `reach` how far it is. */
    update(dt, boat, turn, reach) {
      const fresh = dt === Infinity;
      if (fresh) off = 0;
      const spare = by => spareAt(boat, turn + by, reach);
      let most = -Infinity;
      for (let i = 0; i < AROUND; i++) {
        ring[i] = spare(i * STEP);
        most = Math.max(most, ring[i]);
      }
      const limit = Math.min(0, most - 0.01);
      const { index, by } = wayTo(limit);
      const toGo = by + toEdge(index, limit, spare);
      const blocked = ring[0] <= limit;
      const top = blocked ? PACE.away : PACE.back;
      hold += ((blocked ? 1 : 0) - hold) * ease(dt, 0.2);
      if (fresh) {
        off = toGo;
        pace = 0;
      } else {
        off -= angleTo(last, turn) * hold;
        pace += (clamp(toGo / 0.3, -top, top) - pace) * ease(dt, 0.1);
        off += pace * dt;
      }
      off = angleTo(0, off);
      last = turn;
    },
  };
};
