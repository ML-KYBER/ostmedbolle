import {
  INK,
  THREE,
  ball,
  box,
  createModel,
  lathe,
  rock,
  rod,
  shapeFrom,
  slab,
  tube,
} from '../kit.js';
import { alive, facet, halo, land, pairs, shineWhen, spar, spike, within } from './shapes.js';
import { barrel, crate, gull, lantern, lifebuoy } from './props.js';
import { hull, hullTones } from './ship.js';
import { write } from './letters.js';

const reach = angle => 1 + 0.12 * Math.sin(angle * 3 + 2) + 0.07 * Math.sin(angle * 7 + 1);
const SHIP = { length: 21, beam: 6.4, depth: 6, sheer: 1.3, rake: 2.2 };
const LIE = { at: [0.3, 5.4, -1.6], turn: [-0.44, 0.16, 0.13] };
const HOLES = new Set(['9,2', '10,2', '11,2', '8,3', '9,3', '10,3', '11,3', '10,4', '9,1']);
const NAVY = '#4a3d60',
  RUST = '#8f4a35';

const rocks = model => {
  model.add(
    facet(
      land(
        pairs([10.6, 1, 12.8, 0.6, 14, 0, 14.8, -1.4]),
        angle => reach(angle) * (1 + 0.05 * Math.sin(angle * 11)),
        34,
      ),
    ),
    (x, y, z, nx, ny) => (ny > 0.88 ? '#8c94ab' : '#6f7892'),
    { line: 2.4 },
  );
  for (const [x, z, radius, height, seed, lean] of [
    [-11.4, 3.4, 2.4, 4.6, 1, -0.6],
    [-8.8, 6.4, 1.9, 2.8, 2, 0.3],
    [11.6, 4.4, 2.6, 4, 3, 0.8],
    [8.6, 7.6, 1.6, 2.2, 4, 0.2],
    [4.6, -7.6, 3.4, 6.4, 5, 0.6],
    [-6.6, -7.4, 3, 5, 6, -0.7],
  ])
    model.add(
      spike(radius, height + 1, { sides: 6, seed, lean: [lean, 0], rows: 3 }),
      (px, y, pz, nx, ny, nz) => (ny > 0.55 ? '#a9b2c4' : nx < 0 ? '#8c94ab' : '#6f7892'),
      { at: [x, -0.8, z] },
    );
  for (const [x, z, size, seed] of [
    [2.8, 9.8, 1.3, 1],
    [-3, 9, 1, 2],
    [12.6, -2, 1.4, 3],
  ])
    model.add(rock(size, 0.7, seed), (px, y, pz, nx, ny) => (ny > 0.5 ? '#a9b2c4' : '#7a839d'), {
      at: [x, 0.4, z],
    });
};

const ship = model => {
  const all = within(model, LIE);
  all.add(
    hull({ ...SHIP, hole: (i, j) => HOLES.has(`${i},${j}`) }),
    hullTones(SHIP, [NAVY, '#ff632c', NAVY, RUST, '#7a3b2b'], '#b98352'),
    { line: 2.6 },
  );
  all.add(
    hull({ ...SHIP, inside: true, inset: 0.94, rows: 12 }),
    (x, y) => (y > -2.2 ? '#352539' : '#2a1c2c'),
    {
      at: [0, -0.1, 0],
      line: 0,
    },
  );
  for (const x of [-1.6, 1.9])
    all.add(box(0.26, 4.6, 0.2), '#6b4a55', { at: [x, -2.6, 1.6], turn: [0.12, 0, 0], line: 1.2 });
  all.add(box(15, 0.12, 5), '#241826', { at: [-0.6, -0.3, 0], line: 0 });
  all.add(box(4.6, 0.24, 2.6), '#5a4050', { at: [0.2, -4.1, 0.9], line: 0 });
  crate(all, { at: [1.3, -3.95, 1.4], turn: [0, 0.4, 0], scale: 1.15 });
  barrel(all, { at: [-1.1, -3.95, 1.5], turn: [0, 0, 0.12] });
  for (const [x, y, turn] of [
    [-2.4, -1.7, 0.5],
    [2.7, -1.5, -0.7],
    [3, -3.9, 0.8],
  ])
    all.add(box(1.7, 0.34, 0.12), NAVY, {
      at: [x, y, 3.02 + 0.06 * y],
      turn: [-0.05, 0.1, turn],
      line: 1.6,
    });
  all.add(box(8.2, 1.9, 4.2), '#f0e6d0', { at: [-3.4, 0.95, -0.1], line: 2.4 });
  all.add(box(8.6, 0.2, 4.6), '#fff9ee', { at: [-3.4, 1.98, -0.1], line: 1.8 });
  all.add(box(4.2, 1.6, 3.2), '#f0e6d0', { at: [-3.1, 2.8, -0.1], line: 2.4 });
  all.add(box(4.8, 0.2, 3.8), '#fff9ee', { at: [-3.1, 3.7, -0.1], turn: [0, 0, -0.06], line: 1.8 });
  for (let i = 0; i < 5; i++)
    all.add(rod(0.36, 0.36, 0.14, 10).rotateX(Math.PI / 2), i === 3 ? INK : '#8fb4cc', {
      at: [-6.4 + i * 1.5, 1.05, 2.02],
      line: 1.8,
    });
  for (let i = 0; i < 3; i++)
    all.add(box(0.85, 0.75, 0.14), i === 1 ? INK : '#8fb4cc', {
      at: [-4.4 + i * 1.3, 2.85, 1.52],
      line: 1.6,
    });
  const funnel = within(all, { at: [-3.9, 3.7, -0.1], turn: [0, 0, 0.1] }),
    top = within(funnel, { at: [-0.1, 2.3, 0], turn: [0, 0, 0.72] });
  funnel.add(rod(1.08, 1, 2.5, 14), '#ff632c', { at: [0, 1.2, 0], line: 2.4 });
  funnel.add(ball(1.09, 12, 6), '#d14e32', { at: [-0.08, 2.4, 0], scale: [1, 0.5, 1], line: 1.8 });
  top.add(rod(1.06, 1.02, 0.95, 14), '#fff9ee', { at: [0, 0.55, 0], line: 2 });
  top.add(rod(1.12, 1.06, 1.1, 14), (x, y, z, nx, ny) => (ny > 0.6 ? INK : '#ff632c'), {
    at: [0, 1.5, 0],
    line: 2.4,
  });
  top.add(rod(0.42, 0.42, 0.1, 10).rotateX(Math.PI / 2), '#f0ae55', {
    at: [0, 0.6, 1.03],
    line: 1.6,
  });
  all.add(rod(0.2, 0.26, 5.8, 7), '#a86a3c', { at: [4.6, 3.1, 0], line: 2 });
  for (let i = 0; i < 4; i++)
    all.add(rod(0.005, 0.1, 0.8, 4), '#d9a066', {
      at: [4.6 + 0.13 * Math.cos(i * 1.6), 6.25, 0.13 * Math.sin(i * 1.6)],
      turn: [0.2 * Math.sin(i), 0, 0.2 * Math.cos(i)],
      line: 1.2,
    });
  all.add(spar([4.9, 3.7, 0.2], [9.4, 0.7, 2.4], 0.17, 0.12, 7), '#a86a3c', { line: 2 });
  for (const [from, middle, to] of [
    [
      [4.6, 4, 0],
      [0.8, 2.6, 0.5],
      [-1, 3.6, 0.8],
    ],
    [
      [4.6, 3.6, 0.2],
      [6.2, 0.7, 2.4],
      [7.6, 1.1, 1.8],
    ],
    [
      [8.3, 0.7, 1.9],
      [8.5, -1.8, 1.9],
      [8.2, -4.2, 2],
    ],
  ])
    all.add(tube([from, middle, to], 0.055, 9, 4), '#f3dfae', { line: 1.2 });
  lifebuoy(all, { at: [5.6, -0.35, 3.05], turn: [-0.1, 0.12, 0.3], scale: 1.35 });
  write(all, 'Rundstykket', {
    size: 0.92,
    tone: '#fff9ee',
    at: [5.2, -2.35, 3.24],
    turn: [-0.1, 0.1, 0.02],
    weight: 0.15,
  });
  for (let i = 0; i < 16; i++) {
    const x = -8 + ((i * i * 1.7) % 15.6);
    if (Math.abs(x - 0.4) < 2.6) continue;
    all.add(rod(0.05, 0.2 + 0.07 * (i % 3), 0.2, 5).rotateX(Math.PI / 2), '#e9dfcb', {
      at: [x, -3.3 - ((i * 0.37) % 1.5), 2.78 - 0.55 * ((i * 0.37) % 1) - 0.004 * x * x],
      turn: [0.35, 0, 0],
      line: 1.2,
    });
  }
};

const flag = () => {
  const model = createModel();
  model.add(
    slab(
      shapeFrom(
        pairs([
          0, 0, 0, 1.7, 0.5, 1.72, 1, 1.66, 1.5, 1.7, 2, 1.62, 2.5, 1.66, 3, 1.5, 2.55, 1.28, 2.9,
          1.02, 2.3, 0.88, 2.65, 0.55, 2, 0.5, 2.1, 0.12, 1.5, 0.22, 1, 0.05, 0.5, 0.1,
        ]),
        [
          [1.1, 1.1, 0.2],
          [1.75, 0.8, 0.13],
        ],
      ),
      0.05,
      0,
      5,
    ),
    '#ffb43f',
    { line: 1.8 },
  );
  return model.build();
};

export const buildVrag = () => {
  const model = createModel(),
    group = new THREE.Group();
  rocks(model);
  ship(model);
  crate(model, { at: [5.6, 0.5, 10.4], turn: [0.1, 0.5, 0.2], scale: 1.2 }, '#e3b078');
  barrel(model, { at: [-6.2, 1.1, 9], turn: [Math.PI / 2 - 0.1, 0.8, 0] });
  model.add(lathe(pairs([0, 0, 0.36, 0, 0.42, 0.16, 0.34, 0.32, 0, 0.4]), 10), '#d98a3d', {
    at: [0.5, 1, 10.6],
    line: 1.6,
  });
  gull(model, { at: [-11.6, 3.7, 3.4], turn: [0, 0.8, 0], scale: 1.2 });
  group.add(model.build());

  const lie = new THREE.Object3D();
  lie.position.set(...LIE.at);
  lie.rotation.set(...LIE.turn, 'YXZ');
  const torn = flag(),
    blow = alive(torn, (spot, t) => {
      const part = spot[0] / 3;
      spot[2] += Math.sin(part * 7 - t * 5.4) * 0.34 * part;
      spot[1] += Math.sin(part * 4 - t * 3.8) * 0.12 * part - part * part * 0.35;
    });
  torn.position.set(4.75, 4.3, 0);
  lie.add(torn);
  const bright = createModel();
  lantern(bright, { at: [0.5, -2.75, 2.1], scale: 2.1 });
  bright.add(spar([0.5, -1.2, 2.1], [0.4, 0, 1.9], 0.04, 0.04, 4), INK, { line: 0 });
  bright.add(
    slab(shapeFrom(pairs([-1.9, -4, 2.2, -4, 2.7, -2.4, 1.6, -1, -1.4, -0.9, -2.3, -2.4])), 0.05),
    '#d9822b',
    {
      at: [0.1, 0, -0.6],
      line: 0,
      lamp: true,
    },
  );
  const shine = halo(10, [0.6, -2, 5], 0.85, '#ffc35a'),
    light = bright.build();
  lie.add(light, shine);
  group.add(lie);

  return {
    group,
    parts: { hole: { x: 0.8, y: 3.4, z: 2.6 }, deck: { x: 6.6, y: 6.6, z: -1.6 } },
    shore: 14,
    shape: angle => 14 * reach(angle),
    dock: { x: 0.6, z: 18.4 },
    height: 16,
    update(t, dt, live) {
      const on = Boolean(live?.done);
      light.visible = on;
      shineWhen(shine, on);
      blow(t);
    },
  };
};
