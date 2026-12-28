import { smooth } from '../../assets/js/core/easing.js';
import { bearing, distance } from '../game/places.js';
import { angleTo } from './motion.js';

const LEAST = 1.15;
const PACE = 8;
const AROUND = 3;
const ALONG = 5.5;
const BOW = 0.6;

const between = (from, by, to, share) => {
  const rest = 1 - share;
  return from * rest * rest + 2 * by * rest * share + to * share * share;
};

/** Where the way in bends: along the quay at home, and round the end of a jetty elsewhere. */
const bendOf = (place, from) => {
  const { dock, jetty, kind } = place;
  if (kind === 'havn') {
    const { x, z, heading } = dock;
    return { x: x + Math.sin(heading) * ALONG, z: z + Math.cos(heading) * ALONG };
  }
  const start = place.into(from);
  const end = place.into(dock);
  if (!jetty || start.z >= end.z) return null;
  const off = start.x - jetty.x;
  const clear = Math.max(Math.abs(off), jetty.width / 2 + AROUND);
  return place.out({ x: jetty.x + (Math.sign(off) || 1) * clear, z: end.z });
};

export const createDocking = ({ ocean }) => {
  const { at } = ocean;
  let plan = null;

  const start = (dock, then, { bend, seconds }) => {
    const { x, z, heading } = at;
    const from = { x, z, heading };
    const by = bend ?? { x: (x + dock.x) / 2, z: (z + dock.z) / 2 };
    const length = (distance(from, by) + distance(by, dock) + distance(from, dock)) / 2;
    const time = seconds ?? Math.max(LEAST, length / PACE);
    plan = { dock, then, from, by, length, seconds: time, age: 0 };
    return time;
  };

  return {
    get busy() {
      return plan !== null;
    },
    /** Lays the boat at a dock. Both give the time it takes. */
    to: (dock, then, seconds) => start(dock, then, { seconds }),
    into: (place, then) => start(place.dock, then, { bend: bendOf(place, at) }),
    stop() {
      plan = null;
    },
    update(dt) {
      if (!plan) return;
      plan.age += dt;
      const { dock, from, by, length, seconds, then } = plan;
      const share = Math.min(1, plan.age / seconds);
      const soft = smooth(share);
      const middle = Math.sin(share * Math.PI);
      at.x = between(from.x, by.x, dock.x, soft);
      at.z = between(from.z, by.z, dock.z, soft);
      const turned = from.heading + angleTo(from.heading, dock.heading) * soft;
      const ahead = {
        x: (1 - soft) * (by.x - from.x) + soft * (dock.x - by.x),
        z: (1 - soft) * (by.z - from.z) + soft * (dock.z - by.z),
      };
      const off = angleTo(turned, bearing({ x: 0, z: 0 }, ahead));
      at.heading = turned + off * Math.cos(off / 2) * middle * BOW;
      at.speed = (length / seconds) * middle * 0.8;
      at.slip = at.turning = 0;
      if (share < 1) return;
      at.heading = dock.heading;
      at.speed = 0;
      plan = null;
      then?.();
    },
  };
};
