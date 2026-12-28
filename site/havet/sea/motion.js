import { clamp } from '../../assets/js/core/numbers.js';
import { BUTTERED, HULLS } from '../game/economy.js';
import { ease } from './easing.js';
import { awayFrom, reachOf } from './hull.js';
import { heightAt } from './waves.js';

const CRUISE = 9;
const HULL_GAP = 1.4;

export const angleTo = (from, to) => {
  const turn = (to - from) % (Math.PI * 2);
  if (turn > Math.PI) return turn - Math.PI * 2;
  return turn < -Math.PI ? turn + Math.PI * 2 : turn;
};

const turnRate = share =>
  share < 0.5 ? 0.85 + (1.7 - 0.85) * (share / 0.5) : 1.7 - (1.7 - 1.1) * ((share - 0.5) / 0.5);

const speedTime = (rising, push) => {
  if (rising) return 0.62;
  return push > 0 ? 1.1 : 2.3;
};

export const createMotion = ({ shore, onBump }) => {
  const boat = {
    x: 0,
    z: -30,
    y: 0,
    heading: 0,
    speed: 0,
    slip: 0,
    turning: 0,
    pitch: 0,
    roll: 0,
    lean: 0,
    surf: 0,
    pace: 0,
    aground: 0,
  };
  const obstacles = [];
  let hull = HULLS.jolle;
  let buttered = false;
  let quiet = false;
  let limit = 1;
  let settled = false;
  let bumpRest = 0;

  const onShore = () => {
    const deep = HULL_GAP - shore.at(boat.x, boat.z);
    if (deep <= 0) return null;
    const nx = shore.at(boat.x + 1, boat.z) - shore.at(boat.x - 1, boat.z);
    const nz = shore.at(boat.x, boat.z + 1) - shore.at(boat.x, boat.z - 1);
    const size = Math.hypot(nx, nz) || 1;
    return { nx: nx / size, nz: nz / size, deep, kind: 'land' };
  };

  const onObstacle = obstacle => {
    const { nx, nz, away } = awayFrom(obstacle, boat.x, boat.z);
    const deep = reachOf(boat.heading, nx, nz) - away;
    return deep > 0 ? { nx, nz, deep, kind: obstacle.kind ?? 'afloat' } : null;
  };

  const strike = ({ nx, nz, kind }, dt) => {
    const fx = -Math.sin(boat.heading);
    const fz = -Math.cos(boat.heading);
    const into = -(fx * nx + fz * nz) * boat.speed;
    if (into <= 0) return;
    boat.speed *= 1 - 0.8 * clamp(into / Math.max(1, Math.abs(boat.speed)), 0, 1);
    const side = Math.sign(fx * nz - fz * nx) || 1;
    boat.heading += side * clamp(into, 0, 6) * dt * 0.42;
    boat.aground += dt;
    if (into <= 3.4 || bumpRest > 0) return;
    bumpRest = 2.5;
    onBump?.(kind);
  };

  /** Pushed out of one thing at a time, so it does not slip through a corner between two. */
  const blocked = dt => {
    let worst = null;
    const pushOut = hit => {
      if (!hit) return;
      boat.x += hit.nx * hit.deep;
      boat.z += hit.nz * hit.deep;
      if (!worst || hit.deep > worst.deep) worst = hit;
    };
    pushOut(onShore());
    for (const obstacle of obstacles) pushOut(onObstacle(obstacle));
    if (worst) strike(worst, dt);
    else boat.aground = Math.max(0, boat.aground - dt);
  };

  const float = (time, dt) => {
    const fx = -Math.sin(boat.heading);
    const fz = -Math.cos(boat.heading);
    const level = (along, across) =>
      heightAt(boat.x + fx * along - fz * across, boat.z + fz * along + fx * across, time);
    const bow = level(1.4, 0);
    const stern = level(-1.4, 0);
    const port = level(0, -0.7);
    const starboard = level(0, 0.7);
    const slope = (bow - stern) / 2.8;
    const soft = hull.calm * (quiet ? 0.45 : 1);
    const follow = settled ? ease(dt, 0.07) : 1;
    const y = (bow + stern + port + starboard) / 4 - 0.02;
    boat.y += (y - boat.y) * (settled ? ease(dt, 0.05) : 1);
    boat.pitch += (Math.atan(slope) * 0.85 * soft + 0.055 * boat.pace - boat.pitch) * follow;
    boat.lean +=
      (clamp(boat.turning * boat.speed * 0.03, -0.26, 0.26) * (quiet ? 0.5 : 1) - boat.lean) *
      ease(dt, 0.16);
    boat.roll += (Math.atan2(starboard - port, 1.4) * 0.6 * soft + boat.lean - boat.roll) * follow;
    settled = true;
    return slope;
  };

  const topSpeed = () => CRUISE * hull.speed * (buttered ? BUTTERED : 1) * limit;

  return {
    boat,
    obstacles,
    setHull(id) {
      hull = HULLS[id] ?? HULLS.jolle;
    },
    setButtered(on) {
      buttered = on;
    },
    setQuiet(on) {
      quiet = on;
    },
    setLimit(share) {
      limit = share;
    },
    place(x, z, heading, speed = 0) {
      Object.assign(boat, {
        x,
        z,
        heading,
        speed,
        slip: 0,
        turning: 0,
        lean: 0,
        aground: 0,
        pace: speed / CRUISE,
      });
      settled = false;
    },
    update(dt, time, { throttle = 0, wheel = 0, aim = null }) {
      bumpRest -= dt;
      const share = clamp(Math.abs(boat.speed) / CRUISE, 0, 1);
      const steer = aim === null ? wheel : clamp(-angleTo(boat.heading, aim) * 2.3, -1, 1);
      const push = throttle === 0 && Math.abs(steer) > 0.2 ? 0.16 : throttle;
      const wanted = topSpeed() * push;
      boat.turning +=
        (-steer * turnRate(share) * hull.turn * (boat.speed < -0.2 ? -1 : 1) - boat.turning) *
        ease(dt, 0.15);
      boat.heading += boat.turning * dt;
      const rising = Math.abs(wanted) > Math.abs(boat.speed) || wanted * boat.speed < 0;
      boat.speed += (wanted - boat.speed) * ease(dt, speedTime(rising, push));
      boat.slip +=
        (clamp(boat.turning * boat.speed * 0.16, -2.6, 2.6) - boat.slip) * ease(dt, 0.28);

      const fx = -Math.sin(boat.heading);
      const fz = -Math.cos(boat.heading);
      boat.x += (fx * boat.speed - fz * boat.slip) * dt;
      boat.z += (fz * boat.speed + fx * boat.slip) * dt;
      blocked(dt);

      const slope = float(time, dt);
      const fall = clamp(-slope * 3.2, 0, 1) * clamp(boat.speed / CRUISE, 0, 1);
      if (boat.speed > 2) boat.speed += fall * 3.1 * dt * limit;
      boat.surf += (fall - boat.surf) * ease(dt, 0.35);
      boat.pace = clamp(Math.abs(boat.speed) / CRUISE, 0, 1.15);
    },
  };
};
