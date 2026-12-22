import {
  INK,
  THREE,
  ball,
  box,
  createModel,
  lathe,
  ray,
  rock,
  rod,
  shapeFrom,
  slab,
  tube,
} from '../kit.js';
import { alive, facet, halo, land, shineWhen, spar, within, pairs } from './shapes.js';
import { arch, barrel, crate, gable, gull, jetty, lantern, lifebuoy, pane, tuft } from './props.js';

const TOWER = [-1.6, 3.5, -1.6];
const LAMP = 18.75;
const reach = angle => 1 + 0.07 * Math.sin(angle * 3 + 1) + 0.05 * Math.sin(angle * 7);
const STRIPES = ['#f0532d', '#fffaf0'];

const ground = model => {
  model.add(
    facet(
      land(
        [
          [9.2, 1.5],
          [10.4, angle => 0.95 + 0.2 * Math.sin(angle * 9)],
          [11, 0],
          [11.6, -1.4],
        ],
        angle => reach(angle) * (1 + 0.035 * Math.sin(angle * 13)),
        38,
      ),
    ),
    (x, y, z, nx, ny) => (ny > 0.8 ? '#c3cad8' : y < 0.35 ? '#8791a8' : '#a9b2c4'),
    { line: 2.4 },
  );
  model.add(
    facet(
      land(
        pairs([7, 2.9, 8, 2.55, 8.7, 1.2]),
        angle => reach(angle + 0.5) * (1 + 0.04 * Math.sin(angle * 11)),
        32,
      ),
    ),
    (x, y, z, nx, ny) => (ny > 0.8 ? '#c3cad8' : '#97a1b6'),
    { at: [-0.4, 0, -0.6] },
  );
  model.add(
    land(
      [
        [4.6, 3.55],
        [6, 3.4],
        [6.7, angle => 3 + 0.22 * Math.sin(angle * 12)],
        [6.6, angle => 2.6 + 0.25 * Math.sin(angle * 12)],
      ],
      reach,
      44,
    ),
    (x, y, z, nx, ny) => (ny > 0.7 ? '#8fcf9a' : '#5fa873'),
    { at: [-0.4, 0, -0.6] },
  );
  for (const [x, z, size, seed] of [
    [9.3, 4.6, 1.6, 1],
    [-9.4, 4, 1.9, 2],
    [-6.6, 8, 1.2, 3],
    [6.4, -8, 1.7, 4],
    [-7.8, -6.8, 1.5, 5],
    [10.9, 0.4, 0.9, 6],
    [4.7, 9.1, 0.9, 7],
  ])
    model.add(rock(size, 0.75, seed), (px, py, pz, nx, ny) => (ny > 0.55 ? '#c3cad8' : '#97a1b6'), {
      at: [x, 0.25, z],
    });
};

const tower = model => {
  const all = within(model, { at: TOWER }),
    rings = 6,
    radius = part => 2.75 - 0.95 * part + 0.35 * Math.pow(1 - part, 6),
    walls = Array.from({ length: rings + 1 }, (_, i) => [
      radius(i / rings),
      0.5 + (i / rings) * 12.8,
    ]);
  all.add(lathe(pairs([3.5, -0.4, 3.5, 0.3, 3.2, 0.5, 3, 0.5]), 20), '#c3cad8');
  all.add(lathe(walls, 22), (x, y) => STRIPES[Math.floor(((y - 0.5) / 12.8) * rings) % 2], {
    line: 2.6,
  });
  all.add(
    lathe(pairs([1.8, 13, 2.55, 13.7, 2.75, 13.8, 2.75, 14.1, 1.5, 14.1]), 18),
    (x, y) => (y < 13.7 ? '#3b2a3f' : '#4a3d60'),
    { line: 2.4 },
  );
  for (let i = 0; i < 10; i++) {
    const angle = (i / 10) * Math.PI * 2;
    all.add(rod(0.045, 0.045, 1, 4), '#4a3d60', {
      at: [Math.cos(angle) * 2.6, 14.6, Math.sin(angle) * 2.6],
      line: 1,
    });
  }
  const ring = Array.from({ length: 14 }, (_, i) => [
    Math.cos((i / 14) * Math.PI * 2) * 2.6,
    15.1,
    Math.sin((i / 14) * Math.PI * 2) * 2.6,
  ]);
  all.add(tube(ring, 0.08, 20, 3, true), '#4a3d60', { line: 1.2 });
  all.add(rod(1.5, 1.6, 0.6, 16), '#fffaf0', { at: [0, 14.4, 0] });
  all.add(rod(1.42, 1.42, 2.2, 16), '#7d8fae', { at: [0, 15.75, 0], line: 1.6 });
  for (let i = 0; i < 8; i++) {
    const angle = (i / 8) * Math.PI * 2;
    all.add(box(0.13, 2.2, 0.13), '#4a3d60', {
      at: [Math.cos(angle) * 1.5, 15.75, Math.sin(angle) * 1.5],
      turn: [0, -angle, 0],
      line: 0,
    });
  }
  all.add(rod(1.53, 1.53, 0.1, 16), '#4a3d60', { at: [0, 15.7, 0], line: 0 });
  all.add(
    lathe(
      pairs([
        0, 16.8, 2.05, 16.8, 2.05, 17.05, 0.95, 18.3, 0.35, 18.75, 0.3, 19.2, 0.42, 19.45, 0.07,
        19.8, 0, 21,
      ]),
      14,
    ),
    (x, y) => (y > 19.15 ? '#ffb43f' : y > 17.6 ? '#f0532d' : '#d14e32'),
    { line: 2.4 },
  );
  all.add(slab(arch(1.5, 2.4), 0.5), '#fff9ee', { at: [0, 0.5, 2.85] });
  all.add(slab(arch(1.14, 2.1), 0.7), '#3f9b6b', { at: [0, 0.5, 2.85], line: 1.6 });
  all.add(rod(0.07, 0.07, 0.12, 6), '#ffb43f', {
    at: [0.36, 1.5, 3.24],
    turn: [1.57, 0, 0],
    line: 0,
  });
  for (const [y, turn, z] of [
    [5.4, 0.25, 2.33],
    [9.2, -0.3, 2.02],
  ]) {
    const window = within(all, { at: [0, y, 0], turn: [0, turn, 0] });
    window.add(slab(arch(0.95, 1.4), 0.3), '#fff9ee', { at: [0, 0, z], line: 1.6 });
    window.add(slab(arch(0.62, 1.12), 0.4), '#3b2a3f', { at: [0, 0.12, z], line: 0 });
    window.add(box(1.15, 0.14, 0.5), '#c3cad8', { at: [0, -0.05, z], line: 1.4 });
  }
  for (let i = 0; i < 4; i++)
    all.add(box(1.9 - i * 0.05, 0.22, 0.5), i % 2 ? '#a9b2c4' : '#c3cad8', {
      at: [0, 0.4 - i * 0.2, 3.5 + i * 0.38],
      line: 1.4,
    });
};

const hut = model => {
  const all = gable(model, {
    at: [5, 2.7, 1.2],
    turn: -0.35,
    width: 3.4,
    depth: 3,
    wall: 2.3,
    roof: 1.5,
    walls: '#fff6e2',
    roofs: '#d14e32',
  });
  all.add(box(0.95, 1.7, 0.16), '#3f9b6b', { at: [-0.7, 0.85, 1.52], line: 1.6 });
  pane(all, { at: [0.75, 1.3, 1.52], width: 1, height: 0.95 });
  all.add(box(1.1, 0.24, 0.34), '#a86a3c', { at: [0.75, 0.74, 1.66], line: 1.2 });
  for (const [x, tone] of [
    [0.4, '#ff632c'],
    [0.75, '#ffb43f'],
    [1.1, '#ff632c'],
  ])
    all.add(ball(0.17, 5, 4), tone, { at: [x, 0.95, 1.7], line: 1.2 });
  all.add(box(0.55, 1.5, 0.55), '#b9692b', { at: [0.9, 3.5, -0.6], line: 1.6 });
  all.add(box(0.7, 0.18, 0.7), '#8a5a3a', { at: [0.9, 4.28, -0.6], line: 1.2 });
  lifebuoy(all, { at: [-0.05, 2.75, 1.6], scale: 0.62 });
};

const wash = () => {
  const model = createModel(),
    hang = (points, x, tone, wide) =>
      model.add(slab(shapeFrom(points.map(([px, py]) => [px * wide, py])), 0.06), tone, {
        at: [x, 0, 0],
        line: 1.5,
      });
  hang(
    pairs([
      -0.3, 0, 0.3, 0, 0.72, -0.35, 0.52, -0.62, 0.32, -0.45, 0.34, -1.35, -0.34, -1.35, -0.32,
      -0.45, -0.52, -0.62, -0.72, -0.35,
    ]),
    0,
    (x, y) => (Math.floor((y + 3) * 4.5) % 2 ? '#fff9ee' : '#4a90c8'),
    1,
  );
  hang(
    pairs([-0.35, 0, 0.35, 0, 0.4, -1.5, 0.1, -1.5, 0, -0.6, -0.1, -1.5, -0.4, -1.5]),
    1.45,
    '#ff632c',
    1,
  );
  for (const x of [2.35, 2.8])
    hang(
      pairs([-0.13, 0, 0.13, 0, 0.13, -0.55, 0.36, -0.7, 0.32, -0.88, -0.13, -0.82]),
      x,
      (px, y) => (y < -0.5 ? '#ffb43f' : '#fff9ee'),
      1,
    );
  return model.build();
};

export const buildFyr = () => {
  const model = createModel(),
    group = new THREE.Group();
  ground(model);
  tower(model);
  hut(model);
  jetty(model, { from: 9.4, to: 14.6, y: 1.15, width: 2.6 });
  for (let i = 0; i < 6; i++)
    model.add(box(2.1 - 0.06 * i, 0.7, 0.75), i % 2 ? '#c3cad8' : '#d5dbe6', {
      at: [0.1 - 0.1 * i, 1.05 + i * 0.43, 9.2 - i * 0.56],
      turn: [0, 0.05 * Math.sin(i * 2), 0],
      line: 1.6,
    });
  for (const [x, y, z] of [
    [1.3, 1.6, 9.2],
    [0.95, 3.3, 5.4],
  ])
    model.add(rod(0.07, 0.09, 1.3, 5), '#a86a3c', { at: [x, y + 0.3, z], line: 1.2 });
  model.add(
    tube(
      [
        [1.3, 2.4, 9.2],
        [1.1, 2.8, 7.2],
        [0.95, 4.1, 5.4],
      ],
      0.045,
      8,
      4,
    ),
    '#f3dfae',
    { line: 1 },
  );
  model.add(rod(0.08, 0.1, 2.7, 5), '#a86a3c', { at: [-7, 4.2, 2.4], line: 1.4 });
  model.add(box(0.9, 0.1, 0.1), '#a86a3c', { at: [-7, 5.4, 2.4], turn: [0, 1.2, 0], line: 1.2 });
  model.add(spar([-7, 5.4, 2.4], [-2.9, 5.6, 1.15], 0.025, 0.025, 4), INK, { line: 0 });
  barrel(model, { at: [2.4, 3.3, 3] });
  crate(model, { at: [-0.7, 1.15, 12.4], turn: [0, 0.3, 0], scale: 0.8 });
  lantern(model, { at: [1.45, 2.05, 14.2], scale: 0.9 });
  model.add(
    lathe(pairs([0, 0, 0.2, 0.05, 0.24, 0.22, 0.13, 0.42, 0.09, 0.55, 0, 0.6]), 8),
    '#b8c94a',
    { at: [1, 3.6, 3.9], turn: [0.4, 0, 1.1], line: 1.4 },
  );
  for (const [x, z] of pairs([-5.4, -4.2, 2.6, -5, -5.6, 3, 3, 4.6])) tuft(model, [x, 3.2, z], 0.8);
  gull(model, { at: [9.3, 1.35, 4.6], turn: [0, 0.9, 0], scale: 1.1 });
  group.add(model.build());

  const clothes = wash(),
    blow = alive(clothes, (spot, t) => {
      const down = -spot[1];
      spot[2] += down * (0.16 + 0.17 * Math.sin(t * 2.4 + spot[0] * 1.6));
    });
  clothes.position.set(-6.3, 5.42, 2.2);
  clothes.rotation.y = 0.295;
  group.add(clothes);

  const glass = createModel()
      .add(rod(1.45, 1.45, 2.16, 16), '#ffe27f', {
        at: [TOWER[0], TOWER[1] + 15.75, TOWER[2]],
        line: 0,
        lamp: true,
      })
      .add(rod(0.5, 0.5, 1.2, 8), '#fffdf0', {
        at: [TOWER[0], TOWER[1] + 15.75, TOWER[2]],
        line: 0,
        lamp: true,
      })
      .build(),
    shine = halo(13, [TOWER[0], LAMP + 0.5, TOWER[2]], 0.85, '#ffd98a'),
    beam = new THREE.Group(),
    rays = [0, Math.PI].map(turn => {
      const light = ray(64, 0.5, 6.5);
      light.rotation.y = turn;
      beam.add(light);
      return light;
    });
  beam.position.set(TOWER[0], TOWER[1] + 15.75, TOWER[2]);
  group.add(glass, shine, beam);

  return {
    group,
    parts: { beam },
    shore: 11,
    shape: angle => 11 * reach(angle),
    dock: { x: 0, z: 17.6 },
    height: 24.5,
    update(t, dt, live) {
      const on = Boolean(live?.lit);
      glass.visible = beam.visible = on;
      shineWhen(shine, on);
      beam.rotation.y = t * 0.45;
      rays[0].material.opacity = rays[1].material.opacity = shine.visible ? 1 : 0.55;
      blow(t);
    },
  };
};
