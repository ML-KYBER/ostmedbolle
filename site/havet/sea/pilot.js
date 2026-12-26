import { smooth } from '../../assets/js/core/easing.js';
import { bearing, distance } from '../game/places.js';
import { angleTo } from './motion.js';

const LOOK = 48;
const ROOM = 5.5;

const throttleAt = far => {
  if (far < 7) return 0.3;
  return far < 20 ? 0.55 : 1;
};

export const createPilot = ({ ocean }) => {
  const { shore } = ocean;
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
      if (shore.at(x + sin * away, z + cos * away) < room) return false;
    return true;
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
      const wanted = bearing(ocean.at, goal);
      const far = distance(ocean.at, goal);
      const room = Math.min(ROOM, Math.max(1.5, shore.at(goal.x, goal.z) - 1.5));
      const reach = Math.min(LOOK, Math.max(4, far - 3));
      let aim = wanted;
      if (!free(wanted, reach, room)) {
        aim = null;
        for (let off = 0.18; off < 2.7 && aim === null; off += 0.18)
          for (const way of [side, -side])
            if (free(wanted + way * off, Math.min(reach, 30), ROOM)) {
              side = way;
              aim = wanted + way * (off + 0.08);
              break;
            }
        aim ??= wanted + Math.PI;
      }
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

export const createDocking = ({ ocean }) => {
  let plan = null;
  return {
    get busy() {
      return plan !== null;
    },
    to(dock, seconds, then) {
      const { x, z, heading } = ocean.at;
      plan = { dock, seconds, then, age: 0, from: { x, z, heading } };
    },
    stop() {
      plan = null;
    },
    update(dt) {
      if (!plan) return;
      plan.age += dt;
      const { dock, from, seconds, then } = plan;
      const share = Math.min(1, plan.age / seconds);
      const soft = smooth(share);
      const at = ocean.at;
      at.x = from.x + (dock.x - from.x) * soft;
      at.z = from.z + (dock.z - from.z) * soft;
      at.heading = from.heading + angleTo(from.heading, dock.heading) * soft;
      at.speed = (distance(from, dock) / seconds) * Math.sin(share * Math.PI) * 0.8;
      at.slip = at.turning = 0;
      if (share < 1) return;
      at.speed = 0;
      plan = null;
      then?.();
    },
  };
};
