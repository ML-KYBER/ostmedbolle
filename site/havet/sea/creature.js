import { buildAnimal } from '../models/animals/index.js';
import { buildAfloat } from '../models/afloat/index.js';
import { distance } from '../game/places.js';
import { ease } from './easing.js';
import { angleTo } from './motion.js';

export const createCreature = (ocean, id, { scale = 1, range = 120, lift = 0.4 } = {}) => {
  const model = buildAnimal(id);
  const { group } = model;
  const size = (model.length ?? 1) * scale;
  group.scale.setScalar(scale);
  group.visible = false;
  ocean.scene.add(group);
  return {
    id,
    model,
    group,
    size,
    range,
    lift,
    x: 9999,
    y: 0,
    z: 9999,
    heading: 0,
    bank: 0,
    tilt: 0,
    shown: false,
    away: 9999,
    turnTo(heading, dt, time = 0.4) {
      const turn = angleTo(this.heading, heading);
      this.heading += turn * ease(dt, time);
      return turn;
    },
    place(dt, time) {
      group.visible = this.shown && !ocean.view.inWay(this.x, this.z);
      if (!group.visible) return;
      group.position.set(this.x, this.y, this.z);
      group.rotation.set(this.tilt, this.heading, this.bank, 'YXZ');
      model.update(time, dt);
    },
  };
};

const floaters = {
  svane: { count: 2, scale: 1.25, at: { x: -16, z: -34 }, wide: 9, deep: 5, pace: 0.06 },
  edderfugl: { count: 4, scale: 1.25, place: 'smoer', out: 13, pace: 0.05 },
};

export const createFloaters = (ocean, id) => {
  const plan = floaters[id];
  const middle = plan.at ?? ocean.places.get(plan.place);
  const all = Array.from({ length: plan.count }, () => createCreature(ocean, id, plan));
  let scare = 0;
  let turn = Math.random() * 6;
  return {
    all,
    update(dt, time) {
      const boat = ocean.at;
      const reach = plan.place ? middle.shore + plan.out : 0;
      const push = distance(boat, middle) < (plan.place ? 90 : 60);
      turn += dt * plan.pace;
      let closest = 99;
      all.forEach((bird, i) => {
        const spread = i * 0.12 + (i % 2) * 0.03;
        const angle = turn - spread;
        const side = (i % 2 ? 1.6 : -0.6) + scare * 7;
        const x = plan.place
          ? middle.x + Math.cos(angle) * (reach + side)
          : middle.x + Math.cos(angle - i * 0.5) * plan.wide;
        const z = plan.place
          ? middle.z + Math.sin(angle) * (reach + side)
          : middle.z + Math.sin((angle - i * 0.5) * 2) * plan.deep;
        if (bird.x === 9999) {
          bird.x = x;
          bird.z = z;
        }
        const dx = x - bird.x;
        const dz = z - bird.z;
        const pace = ease(dt, scare > 0.1 ? 0.7 : 1.4);
        bird.x += dx * pace;
        bird.z += dz * pace;
        if (Math.hypot(dx, dz) > 0.05) bird.turnTo(Math.atan2(-dx, -dz), dt, 0.6);
        bird.away = distance(bird, boat);
        closest = Math.min(closest, bird.away);
        bird.shown = push || bird.away < 170;
        bird.y = ocean.height(bird.x, bird.z);
        bird.model.pose(scare > 0.35 ? 'flyv' : 'svoem', 1);
        if (scare > 0.35) bird.y += Math.min(1, scare) * 0.9;
        bird.place(dt, time);
      });
      if (closest < 6 && boat.speed > 3) scare = 1;
      scare = Math.max(0, scare - dt * 0.24);
    },
  };
};

export const createJellies = ocean => {
  const spots = [
    [-24, -48],
    [21, -44],
    [-9, -58],
    [30, -62],
    [12, -40],
    [-34, -66],
  ];
  const all = spots.map(([x, z], i) => {
    const jelly = createCreature(ocean, 'vandmand', { scale: 1.8, range: 46, lift: 0.1 });
    Object.assign(jelly, { x, z, heading: i });
    return jelly;
  });
  return {
    all,
    update(dt, time) {
      all.forEach((jelly, i) => {
        jelly.away = distance(jelly, ocean.at);
        jelly.shown = jelly.away < 90;
        if (!jelly.shown) return jelly.place(dt, time);
        jelly.y = ocean.height(jelly.x, jelly.z) - 0.02 + Math.sin(time * 0.9 + i) * 0.05;
        jelly.heading += dt * 0.1;
        jelly.place(dt, time);
      });
    },
  };
};

export const createPerched = (ocean, id, { place, spot, scale = 1.6, poses, range = 110 }) => {
  const bird = createCreature(ocean, id, { scale, range, lift: 0.5 });
  const home = ocean.places.get(place);
  const at = home.out(spot);
  Object.assign(bird, { x: at.x, y: spot.y, z: at.z, heading: home.turn + (spot.turn ?? 0) });
  return {
    all: [bird],
    update(dt, time) {
      bird.away = distance(bird, ocean.at);
      bird.shown = bird.away < 220;
      if (bird.shown) bird.model.pose(poses[Math.floor(time / 7) % poses.length], 1);
      bird.place(dt, time);
    },
  };
};

export const createCrab = ocean => {
  const crab = createCreature(ocean, 'krabbe', { scale: 2.6, range: 42, lift: 0.2 });
  const raft = buildAfloat('kasse');
  const home = ocean.places.get('vrag');
  const at = home.out({ x: -9.5, z: 19 });
  raft.group.scale.setScalar(1.5);
  ocean.scene.add(raft.group);
  return {
    all: [crab],
    update(dt, time) {
      const y = ocean.height(at.x, at.z);
      const away = distance(at, ocean.at);
      crab.away = away;
      crab.shown = away < 130;
      raft.group.visible = crab.shown && !ocean.view.inWay(crab.x, crab.z);
      if (!crab.shown) return crab.place(dt, time);
      raft.group.position.set(at.x, y, at.z);
      raft.group.rotation.set(Math.sin(time * 1.1) * 0.07, 0.4, Math.cos(time * 0.9) * 0.07);
      const side = Math.sin(time * 0.7) * 0.34;
      crab.x = at.x + side;
      crab.z = at.z;
      crab.y = y + 0.72 + Math.cos(time * 0.9) * 0.05;
      crab.heading = Math.PI + 0.4;
      crab.model.pose(away < 22 ? 'vink' : 'gaa', 1);
      crab.place(dt, time);
    },
  };
};

export const createSoarers = (ocean, id, { place, count, scale, wide, high, pace, range }) => {
  const home = ocean.places.get(place);
  const all = Array.from({ length: count }, () =>
    createCreature(ocean, id, { scale, range, lift: 0 }),
  );
  return {
    all,
    update(dt, time) {
      all.forEach((bird, i) => {
        const turn = time * pace + (i / count) * Math.PI * 2;
        const out = wide + Math.sin(time * 0.2 + i * 2) * wide * 0.2;
        bird.x = home.x + Math.cos(turn) * out;
        bird.z = home.z + Math.sin(turn) * out;
        bird.y = high + Math.sin(time * 0.35 + i * 1.7) * 2.4 + i * 1.6;
        bird.heading = -turn - Math.PI;
        bird.bank = 0.32;
        bird.away = distance(bird, ocean.at);
        bird.shown = bird.away < 330;
        if (bird.shown) bird.model.pose('flyv', 1);
        bird.place(dt, time);
      });
    },
  };
};
