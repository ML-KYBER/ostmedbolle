import { distance } from '../game/places.js';
import { isTold } from '../game/state.js';
import { createCreature } from './creature.js';
import { ease } from './easing.js';
import { angleTo } from './motion.js';

const TAU = Math.PI * 2;

export const createPod = ({ ocean, sound }) => {
  const all = [0, 1, 2].map(i =>
    Object.assign(createCreature(ocean, 'marsvin', { scale: 1.2 - i * 0.12, lift: 0.2 }), {
      phase: i * 0.37,
      wet: true,
    }),
  );
  const seats = [
    [4.6, 5],
    [-4.4, 3.2],
    [6.4, 1.2],
  ];
  let left = 0;
  let fade = 0;

  return {
    all,
    get busy() {
      return left > 0;
    },
    call(seconds = 17) {
      if (left <= 0) {
        const { x, z, heading } = ocean.at;
        all.forEach((one, i) => {
          const turn = heading + (i - 1) * 0.5;
          one.x = x - Math.sin(turn) * (34 + i * 5);
          one.z = z - Math.cos(turn) * (34 + i * 5);
          one.heading = heading + Math.PI;
        });
      }
      left = seconds;
    },
    update(dt, time) {
      left = Math.max(0, left - dt);
      fade += ((left > 0 ? 1 : 0) - fade) * ease(dt, 0.8);
      const boat = ocean.at;
      const fx = -Math.sin(boat.heading);
      const fz = -Math.cos(boat.heading);
      all.forEach((one, i) => {
        one.shown = fade > 0.03;
        if (!one.shown) return one.place(dt, time);
        const [side, ahead] = seats[i];
        const bend = Math.sin(time * 0.5 + i * 2) * 0.8;
        const x = boat.x + fx * (ahead + bend) - fz * (side + bend);
        const z = boat.z + fz * (ahead + bend) + fx * (side + bend);
        const dx = x - one.x;
        const dz = z - one.z;
        const pace = Math.min(
          1,
          (Math.max(7, boat.speed + 5) * dt) / Math.max(0.01, Math.hypot(dx, dz)),
        );
        one.x += dx * Math.min(pace, ease(dt, 0.55));
        one.z += dz * Math.min(pace, ease(dt, 0.55));
        one.turnTo(Math.hypot(dx, dz) > 6 ? Math.atan2(-dx, -dz) : boat.heading, dt, 0.35);
        one.phase = (one.phase + dt / (3.1 + i * 0.5)) % 1;
        const leaping = one.phase < 0.36 && boat.speed > 3.4;
        const share = one.phase / 0.36;
        const y = ocean.height(one.x, one.z);
        if (leaping) {
          one.y = y - 0.5 + Math.sin(share * Math.PI) * 1.75;
          one.tilt = (0.5 - share) * 1.9;
          one.model.pose('spring', 1);
        } else {
          one.y = y - 0.17 + Math.sin(time * 2.2 + i) * 0.12 - (1 - fade) * 1.4;
          one.tilt = Math.cos(time * 2.2 + i) * 0.14;
          one.model.pose('svoem', 1);
        }
        const wet = one.y < y + 0.12;
        if (wet !== one.wet) {
          ocean.rings.add(one.x, one.z, { size: wet ? 2.5 : 1.8 });
          sound.play(wet ? 'plask' : 'pust', { size: 0.35 });
        }
        one.wet = wet;
        one.away = distance(one, boat);
        one.place(dt, time);
      });
    },
  };
};

export const createShoal = ({ ocean, sound }) => {
  const home = ocean.places.get('hvede');
  const middle = { x: home.x - 42, z: home.z + 30 };
  const all = Array.from({ length: 5 }, (_, i) =>
    Object.assign(createCreature(ocean, 'hornfisk', { scale: 1.5, range: 70, lift: 0.3 }), {
      phase: -i * 0.09,
    }),
  );
  let rest = 1;
  let turn = 0.6;
  let from = { ...middle };

  const start = spot => {
    from = spot;
    turn = Math.random() * TAU;
    rest = 0;
    all.forEach((fish, i) => (fish.phase = -i * 0.1));
  };

  return {
    all,
    leap(spot) {
      start(spot);
    },
    update(dt, time) {
      if (rest > 0) {
        rest -= dt;
        if (rest <= 0 && distance(middle, ocean.at) < 80)
          start({
            x: middle.x + (Math.random() - 0.5) * 22,
            z: middle.z + (Math.random() - 0.5) * 22,
          });
        else if (rest <= 0) rest = 2;
      }
      let last = 1;
      all.forEach((fish, i) => {
        fish.phase += dt / 0.95;
        last = fish.phase;
        fish.shown = fish.phase > 0 && fish.phase < 1;
        if (!fish.shown) return fish.place(dt, time);
        const along = (fish.phase - 0.5) * 5.4;
        const side = (i - 2) * 0.75;
        fish.x = from.x - Math.sin(turn) * along - Math.cos(turn) * side;
        fish.z = from.z - Math.cos(turn) * along + Math.sin(turn) * side;
        const y = ocean.height(fish.x, fish.z);
        fish.y = y - 0.3 + Math.sin(fish.phase * Math.PI) * 1.7;
        fish.heading = turn;
        fish.tilt = (0.5 - fish.phase) * 1.8;
        fish.away = distance(fish, ocean.at);
        fish.model.pose('spring', 1);
        if (!fish.splashed && fish.phase > 0.9) {
          fish.splashed = true;
          ocean.rings.add(fish.x, fish.z, { size: 1.1 });
          if (i === 0) sound.play('plask', { size: 0.12 });
        }
        fish.place(dt, time);
      });
      if (rest <= 0 && last >= 1) {
        rest = 3.2 + Math.random() * 3;
        all.forEach(fish => (fish.splashed = false));
      }
    },
  };
};

const SCRIPT = [
  ['blaas', 3.2],
  ['ryg', 3.4],
  ['blaas', 2.8],
  ['ryg', 3.2],
  ['hale', 4],
  [null, 9],
];

export const createWhale = ({ ocean, sound }) => {
  const whale = createCreature(ocean, 'pukkelhval', { range: 260, lift: 1.2 });
  let step = -1;
  let age = 0;
  let rounds = 0;
  let sunk = 1;

  const enter = next => {
    step = next % SCRIPT.length;
    age = 0;
    const [pose] = SCRIPT[step];
    if (pose === 'blaas') sound.play('pust', { size: 1, away: whale.away });
    if (pose === 'hale') sound.play('plask', { size: 0.9, away: whale.away });
    if (next >= SCRIPT.length) rounds -= 1;
  };

  return {
    all: [whale],
    get busy() {
      return rounds > 0;
    },
    call(spot, heading) {
      Object.assign(whale, { x: spot.x, z: spot.z, heading });
      rounds = 3;
      enter(0);
    },
    update(dt, time) {
      if (rounds <= 0) {
        whale.shown = false;
        return whale.place(dt, time);
      }
      age += dt;
      const [pose, long] = SCRIPT[step];
      const share = Math.min(1, age / long);
      sunk += ((pose ? 0 : 1) - sunk) * ease(dt, pose ? 0.7 : 0.9);
      const boat = ocean.at;
      const flee = distance(whale, boat) < 26 ? 1 : 0;
      whale.heading +=
        angleTo(whale.heading, Math.atan2(-(whale.x - boat.x), -(whale.z - boat.z))) *
        flee *
        ease(dt, 2);
      const pace = 2.1 + flee * 3;
      whale.x -= Math.sin(whale.heading) * pace * dt;
      whale.z -= Math.cos(whale.heading) * pace * dt;
      whale.y = ocean.height(whale.x, whale.z) * 0.4 - sunk * 6;
      whale.shown = sunk < 0.97;
      whale.away = distance(whale, boat);
      whale.model.pose(
        pose ?? 'hale',
        pose ? Math.sin(Math.min(1, share * 1.15) * Math.PI) ** 0.6 : 1,
      );
      if (Math.random() < dt * 2 && sunk < 0.4)
        ocean.rings.add(whale.x + (Math.random() - 0.5) * 7, whale.z + (Math.random() - 0.5) * 7, {
          size: 5.5,
          start: 1.5,
          life: 2.4,
        });
      whale.place(dt, time);
      if (age >= long) enter(step + 1);
    },
  };
};

export const createDrifter = ({ ocean }) => {
  const other = createCreature(ocean, 'andet', { scale: 2.1, range: 60, lift: 0.4 });
  Object.assign(other, { x: -120, z: -300 });
  return {
    all: [other],
    put(spot) {
      other.x = spot.x;
      other.z = spot.z;
    },
    update(dt, time) {
      other.x += Math.sin(time * 0.11) * dt * 0.3;
      other.z += Math.cos(time * 0.13) * dt * 0.3;
      other.heading += dt * 0.16;
      other.away = distance(other, ocean.at);
      other.shown = other.away < 220;
      if (other.shown) {
        other.y = ocean.height(other.x, other.z);
        other.tilt = Math.sin(time * 1.2) * 0.07;
        other.bank = Math.cos(time * 0.9) * 0.08;
        other.model.pose('svoem', 1);
      }
      other.place(dt, time);
    },
  };
};

export const createGhost = ({ ocean, onSplit }) => {
  const ship = createCreature(ocean, 'hollandaise', { range: 230, lift: 2.4 });
  const path = time => ({
    x: -60 + Math.cos(time * 0.021) * 190,
    z: -330 + Math.sin(time * 0.021) * 150,
  });
  let shown = 0;
  let away = 0;
  let offset = Math.random() * 200;
  return {
    all: [ship],
    update(dt, time, night) {
      away = Math.max(0, away - dt);
      const here = path(time + offset);
      const next = path(time + offset + 2);
      ship.x = here.x;
      ship.z = here.z;
      ship.heading = Math.atan2(-(next.x - here.x), -(next.z - here.z));
      ship.away = distance(ship, ocean.at);
      const clear = ocean.shore.at(ship.x, ship.z) > 9;
      if (night && away <= 0 && shown > 0.6 && ship.away < 46) {
        away = 46;
        onSplit(!isTold('hollandaise'));
      }
      shown += ((night && away <= 0 && clear ? 1 : 0) - shown) * ease(dt, 1.1);
      ship.shown = shown > 0.02 && ship.away < 420;
      ship.y = ocean.height(ship.x, ship.z) + 0.25 + (1 - shown) * 1.5;
      ship.tilt = Math.sin(time * 0.8) * 0.04;
      ship.model.pose('svind', 1 - shown);
      ship.place(dt, time);
      if (away > 45) offset += 90;
    },
  };
};
