import { THREE, createModel, glow, shapeFrom, tube } from '../kit.js';
import { discard } from './cloth.js';
import { figures } from './figures.js';
import { sheet } from './forms.js';
import { croissant } from './hull-croissant.js';
import { jolle } from './hull-jolle.js';
import { rugbroed } from './hull-rugbroed.js';
import { createLantern, hookFor, lampAt } from './lantern.js';
import { createPennant } from './pennant.js';
import { createSail } from './sails.js';
import { DECK, FLOOR, MAST, addNet, addTrim } from './trim.js';

const hulls = { jolle, rugbroed, croissant };
const FULL_SAIL = 6;
const START = {
  hull: 'jolle',
  sail: 'ost',
  pennant: 'roed',
  figure: 'ingen',
  lantern: 1,
  net: false,
};

const buildKnife = () =>
  createModel()
    .add(
      sheet(
        shapeFrom([
          [-0.1, -1.18],
          [0.02, -1.24],
          [0.12, -1.1],
          [0.13, -0.16],
          [0.05, 0],
          [-0.05, 0],
          [-0.1, -0.12],
        ]),
        { depth: 0.045 },
      ),
      (x, y, z, nx, ny, nz) => (Math.abs(nz) > 0.5 ? '#dfe6ee' : '#a9b2c4'),
      { line: 1.8 },
    )
    .add(new THREE.CapsuleGeometry(0.062, 0.5, 2, 6), '#ff632c', { at: [0, 0.3, 0], line: 1.8 })
    .add(new THREE.CylinderGeometry(0.07, 0.07, 0.05, 6), '#97a1b6', {
      at: [0, 0.02, 0],
      line: 1.4,
    })
    .add(new THREE.SphereGeometry(0.09, 6, 4), '#ffe27f', {
      at: [0.03, -0.3, 0.02],
      scale: [1, 0.7, 0.7],
      line: 1.4,
    })
    .build();

const buildSix = () =>
  createModel()
    .add(new THREE.TorusGeometry(0.085, 0.036, 6, 12), '#ffb43f', { line: 1.6 })
    .add(
      tube(
        [
          [-0.083, 0.0, 0],
          [-0.075, 0.12, 0],
          [-0.02, 0.22, 0],
          [0.07, 0.25, 0],
        ],
        0.036,
        6,
        6,
      ),
      '#ffd27a',
      { line: 1.6 },
    )
    .build();

const sackSpots = () => [
  { x: -0.3, y: DECK + 0.06, z: -0.98 },
  { x: 0.06, y: DECK + 0.06, z: -1.06 },
  { x: 0.42, y: DECK + 0.06, z: -0.98 },
  { x: -0.1, y: DECK + 0.31, z: -1 },
  { x: 0.27, y: DECK + 0.31, z: -1 },
  { x: 0.12, y: DECK + 0.56, z: -1 },
];

const flagSpots = [2.88, 2.52, 2.16].map(y => ({ x: 0.22, y, z: MAST.z + 0.06 }));

export const buildBoat = () => {
  const group = new THREE.Group(),
    rig = new THREE.Group(),
    rudder = new THREE.Group(),
    vane = new THREE.Group(),
    [seat, bow, stern] = Array.from({ length: 3 }, () => new THREE.Object3D()),
    lantern = createLantern(),
    starlight = glow(2.6, '#8fa4ff', 0.5),
    knife = buildKnife(),
    first = buildSix(),
    sixes = flagSpots.map(({ x, y, z }, i) => {
      const six = i ? first.clone() : first;
      six.position.set(x, y, z);
      six.scale.setScalar(0.85);
      six.visible = false;
      return six;
    });
  let worn = {},
    still = null,
    lamp = null,
    sail = null,
    pennant = null,
    fill = 0.4;

  seat.position.set(0, FLOOR, 0.78);
  vane.position.set(0, MAST.top - 0.28, MAST.z);
  vane.rotation.order = 'YXZ';
  starlight.position.set(-0.6, 1, 0.1);
  knife.rotation.set(0.3, 0.7, -0.24, 'YXZ');
  rudder.add(knife);
  rig.add(starlight);
  group.add(rig, rudder, vane, seat, bow, stern, lantern.swing, lantern.light, ...sixes);

  const swap = (parent, before, after) => {
    if (before) {
      parent.remove(before);
      discard(before);
    }
    parent.add(after);
  };

  const dress = wish => {
    const next = { ...START, ...worn, ...wish },
      changed = (...keys) => keys.some(key => next[key] !== worn[key]),
      { spots, profile } = hulls[next.hull],
      hull = hulls[next.hull];
    if (changed('hull', 'figure', 'net')) {
      const model = createModel(),
        before = still;
      hull.build(model);
      addTrim(model, { spots, profile });
      hookFor(model, spots.hook);
      figures[next.figure](model, spots.figure);
      if (next.net) addNet(model);
      still = model.build();
      swap(group, before, still);
      bow.position.set(...spots.bow);
      stern.position.set(...spots.stern);
      rudder.position.set(...spots.knife);
      lantern.swing.position.set(...lampAt(spots.hook));
      lantern.light.position.set(0, 0.5, spots.bow[2]);
      rig.scale.setScalar(spots.sail ?? 1);
      rig.position.set(0, 0.94 + spots.rig, MAST.z);
    }
    if (changed('lantern')) {
      const before = lamp;
      lamp = lantern.build(next.lantern);
      if (before) {
        lantern.swing.remove(before);
        discard(before);
      }
    }
    if (changed('sail')) {
      const before = sail?.group;
      sail = createSail(next.sail);
      swap(rig, before, sail.group);
      starlight.userData.wanted = sail.glows;
      starlight.visible = false;
    }
    if (changed('pennant')) {
      const before = pennant?.group;
      pennant = createPennant(next.pennant);
      swap(vane, before, pennant.group);
    }
    worn = next;
  };

  dress(START);
  vane.scale.setScalar(1.25);
  vane.rotation.set(0.45, Math.PI / 2, 0.22);

  return {
    group,
    dress,
    parts: {
      seat,
      pennant: vane,
      deck: sackSpots(),
      flags: flagSpots,
      six: (i, on = true) => (sixes[i].visible = on),
      bow,
      stern,
      rig,
      rudder,
      lantern: lantern.swing,
    },
    update(t, dt, live) {
      const speed = live?.speed ?? 0,
        lean = live?.lean ?? 0,
        goal = live?.goal,
        wind = Math.min(1, speed / FULL_SAIL + (live?.surf ?? 0) * 0.4);
      fill += (wind - fill) * Math.min(1, dt * 2.4);
      sail.update(t, fill);
      pennant.update(t, fill);
      rig.rotation.y = 0.5 - 0.12 * fill + lean * 0.1 + Math.sin(t * 1.3) * 0.03;
      rudder.rotation.y += (lean * 0.7 - rudder.rotation.y) * Math.min(1, dt * 7);
      const aim = Math.PI / 2 + (Number.isFinite(goal) ? goal : 2.5 + Math.sin(t * 0.7) * 0.2),
        off = Math.atan2(Math.sin(aim - vane.rotation.y), Math.cos(aim - vane.rotation.y));
      vane.rotation.y += off * Math.min(1, dt * 5);
      lantern.update(t, lean, fill);
      for (let i = 0; i < 3; i++) sixes[i].rotation.y = Math.sin(t * 1.7 + i) * 0.3;
    },
  };
};
