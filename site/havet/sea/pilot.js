import { bearing, distance } from '../game/places.js';
import { angleTo } from './motion.js';

const LOOK = 48;
const ROOM = 5.5;
const TIGHT = 2.2;
const STEP = 0.18;
/** He goes round with good room to both sides, but rather close by than the long way round. */
const WAYS = [
  { room: ROOM, most: 1.6 },
  { room: TIGHT, most: 2.7 },
];

const QUAY_END = { x: 32, z: -9 };
const BEHIND = -3;

/** From the water behind the quay the only way out is round the end of it. */
const nextLeg = (at, goal) => {
  if (at.z < BEHIND || Math.abs(at.x) > QUAY_END.x) return goal;
  return { x: at.x < 0 ? -QUAY_END.x : QUAY_END.x, z: QUAY_END.z };
};

const throttleAt = far => {
  if (far < 7) return 0.3;
  return far < 20 ? 0.55 : 1;
};

export const createPilot = ({ ocean }) => {
  const output = { throttle: 0, wheel: 0, aim: 0, active: true };
  let goal = null;
  let side = 1;
  let held = null;
  let arrived = null;

  const free = (turn, reach, room) => {
    const { x, z } = ocean.at;
    const sin = -Math.sin(turn);
    const cos = -Math.cos(turn);
    for (let away = 5; away <= reach; away += 4)
      if (ocean.roomAt(x + sin * away, z + cos * away) < room) return false;
    return true;
  };

  const wayRound = (wanted, reach) => {
    for (const { room, most } of WAYS)
      for (let off = STEP; off < most; off += STEP)
        for (const way of [side, -side])
          if (free(wanted + way * off, reach, room)) {
            side = way;
            return wanted + way * (off + 0.08);
          }
    return wanted + Math.PI;
  };

  return {
    get active() {
      return goal !== null;
    },
    to(spot, then) {
      goal = spot;
      arrived = then ?? null;
      held = null;
    },
    stop() {
      goal = null;
      arrived = null;
    },
    steer() {
      const leg = nextLeg(ocean.at, goal);
      const wanted = bearing(ocean.at, leg);
      const far = distance(ocean.at, goal);
      const room = Math.min(ROOM, Math.max(1.5, ocean.roomAt(leg.x, leg.z) - 1.5));
      const reach = Math.min(LOOK, Math.max(4, far - 3));
      const aim = free(wanted, reach, room) ? wanted : wayRound(wanted, Math.min(reach, 30));
      held = held === null ? aim : held + angleTo(held, aim) * 0.16;
      output.aim = held;
      output.throttle = throttleAt(far);
      if (far < 4.2) {
        const then = arrived;
        this.stop();
        then?.();
      }
      return output;
    },
  };
};
