import { INK, THREE, ball, box, createModel, lathe, rod, shapeFrom, slab } from '../kit.js';
import { halo, pairs, shineWhen, spar, within } from './shapes.js';
import { gull, pennant } from './props.js';

const LAMPS = [-1.62, 7.58, -15.8];

const lamps = model => {
  for (const x of LAMPS) {
    const all = within(model, { at: [x, 2, 2.3] });
    all.add(lathe(pairs([0.28, 0, 0.28, 0.36, 0.1, 0.44, 0.08, 3.8, 0.2, 3.9]), 6), '#3b2a3f', {
      line: 1.8,
    });
    all.add(rod(0.34, 0.24, 0.8, 6), '#ffe9a8', { at: [0, 4.3, 0], line: 1.8, lamp: true });
    all.add(rod(0.06, 0.44, 0.4, 6), '#3b2a3f', { at: [0, 4.88, 0], line: 1.8 });
    all.add(ball(0.1, 5, 4), '#3b2a3f', { at: [0, 5.14, 0], line: 1.2 });
  }
};

const bench = model => {
  const all = within(model, { at: [-11.4, 2, 1.7], turn: [0, 0.06, 0] });
  for (const [y, z, turn] of [
    [0.72, 0.1, 0],
    [0.72, 0.42, 0],
    [1.12, -0.2, 1.35],
    [1.46, -0.27, 1.35],
  ])
    all.add(box(2.9, 0.12, 0.27), '#5fa873', { at: [0, y, z], turn: [turn, 0, 0], line: 1.6 });
  for (const x of [-1.15, 1.15]) {
    all.add(box(0.14, 0.7, 0.7), '#4a3d60', { at: [x, 0.35, 0.22], line: 1.6 });
    all.add(box(0.12, 1, 0.12), '#4a3d60', { at: [x, 1.12, -0.26], turn: [-0.2, 0, 0], line: 1.4 });
  }
  all.add(lathe(pairs([0, 0, 0.28, 0, 0.32, 0.12, 0.26, 0.22, 0, 0.27]), 9), '#d98a3d', {
    at: [0.7, 0.8, 0.28],
    line: 1.4,
  });
  all.add(box(0.62, 0.03, 0.5), '#cfeafa', { at: [0.7, 0.79, 0.28], turn: [0, 0.4, 0], line: 1 });
};

const flags = model => {
  const tones = ['#ff632c', '#fff9ee', '#ffb43f', '#7cc8f2'],
    ropes = [
      [
        [-13.4, 7.2, -5],
        [2.6, 10.3, 3.1],
      ],
      [
        [2.6, 10.3, 3.1],
        [16.2, 8.4, 2.8],
      ],
    ];
  model.add(rod(0.08, 0.12, 6.6, 7), '#fff9ee', { at: [16.2, 5.2, 2.8], line: 1.6 });
  model.add(ball(0.18, 7, 5), '#ffb43f', { at: [16.2, 8.6, 2.8], line: 1.4 });
  for (const [a, b] of ropes) {
    const from = new THREE.Vector3(...a),
      to = new THREE.Vector3(...b),
      count = 10,
      turn = Math.atan2(-(to.z - from.z), to.x - from.x),
      hang = part => {
        const spot = from.clone().lerp(to, part);
        spot.y -= 5.6 * part * (1 - part);
        return spot;
      };
    for (let i = 0; i < count; i++) {
      const start = hang(i / count),
        end = hang((i + 1) / count),
        middle = start.clone().add(end).multiplyScalar(0.5);
      model.add(spar(start.toArray(), end.toArray(), 0.03, 0.03, 3), INK, { line: 0 });
      model.add(slab(shapeFrom(pairs([-0.42, 0, 0.42, 0, 0, -0.95])), 0.05), tones[i % 4], {
        at: [middle.x, middle.y, middle.z],
        turn: [0.12 * Math.sin(i * 2), turn, 0],
        line: 1.4,
      });
    }
  }
};

const stall = model => {
  const all = within(model, { at: [21, 2, 1.2], turn: [0, -0.1, 0] });
  all.add(box(3.3, 1.1, 1.3), '#d9a066', { at: [0, 0.55, 0], line: 2 });
  all.add(box(3.6, 0.14, 1.6), '#e3b078', { at: [0, 1.15, 0], line: 1.6 });
  all.add(
    slab(
      new THREE.Shape(
        pairs([-0.55, -0.3, 0.55, -0.3, 0.55, 0.05, -0.55, 0.35]).map(
          ([x, y]) => new THREE.Vector2(x, y),
        ),
      ),
      0.12,
    ),
    '#ffb43f',
    {
      at: [0, 0.6, 0.68],
      line: 1.6,
    },
  );
  for (const x of [-1.55, 1.55])
    all.add(box(0.13, 3, 0.13), '#a86a3c', { at: [x, 1.6, -0.4], line: 1.6 });
  for (let i = 0; i < 6; i++)
    all.add(
      slab(
        shapeFrom(pairs([0, 0, 1.75, -0.62, 1.78, -0.95, 1.62, -0.98, 1.6, -0.74, 0, -0.15])),
        0.64,
      ).rotateY(-Math.PI / 2),
      i % 2 ? '#fff9ee' : '#ff632c',
      { at: [-1.6 + i * 0.64, 3.3, -0.55], line: 1.8 },
    );
  for (const [x, y, z, r, tall, tone] of [
    [-1.05, 1.42, 0, 0.45, 0.4, '#ffb43f'],
    [-1, 1.78, 0.05, 0.38, 0.32, '#d14e32'],
    [0.2, 1.38, 0.1, 0.4, 0.32, '#ffd27a'],
  ])
    all.add(rod(r, r, tall, 12), (px, py, pz, nx, ny) => (ny > 0.5 ? '#ffd27a' : tone), {
      at: [x, y, z],
      line: 1.8,
    });
  all.add(slab(shapeFrom(pairs([-0.5, 0, 0.5, 0, 0.5, 0.62])), 0.4), '#ffb43f', {
    at: [1.1, 1.24, 0.1],
    turn: [0, -0.2, 0],
    line: 1.8,
  });
};

const statue = model => {
  const all = within(model, { at: [-18.9, 2, 0.8], turn: [0, 0.35, 0] });
  all.add(box(2.1, 0.3, 2.1), '#97a1b6', { at: [0, 0.15, 0], line: 2 });
  all.add(box(1.5, 1.6, 1.5), '#c3cad8', { at: [0, 1.1, 0], line: 2 });
  all.add(box(1.8, 0.24, 1.8), '#a9b2c4', { at: [0, 2, 0], line: 1.8 });
  all.add(box(0.95, 0.5, 0.1), '#ffb43f', { at: [0, 1.2, 0.78], line: 1.4 });
  gull(
    all,
    { at: [0, 2.12, -0.1], scale: 2.5 },
    { body: '#ffd27a', wing: '#f0ae3a', tip: '#dd8a25' },
  );
  all.add(lathe(pairs([0, 0, 0.34, 0, 0.38, 0.14, 0.3, 0.28, 0, 0.34]), 9), '#dd8a25', {
    at: [0.75, 2.12, 0.55],
    line: 1.6,
  });
};

const THINGS = { lygter: lamps, baenk: bench, flag: flags, ostebod: stall, statue };

export const purchases = () => {
  const group = new THREE.Group(),
    shines = LAMPS.map(x => halo(6, [x, 6.3, 2.6], 0.75)),
    pole = createModel().add(pennant(1.8, 1.1), '#ff632c', { line: 1.8 }).build();
  pole.position.set(16.2, 7.4, 2.8);
  group.add(pole, ...shines);
  let standing = null,
    count = -1;
  const arrange = built => {
    if (standing) {
      group.remove(standing);
      for (const mesh of standing.children) mesh.geometry.dispose();
    }
    const model = createModel();
    for (const [name, make] of Object.entries(THINGS)) if (built?.has(name)) make(model);
    standing = model.build();
    group.add(standing);
    count = built?.size ?? 0;
  };
  return {
    group,
    update(t, built) {
      if ((built?.size ?? 0) !== count) arrange(built);
      pole.visible = Boolean(built?.has('flag'));
      for (let i = 0; i < shines.length; i++) shineWhen(shines[i], Boolean(built?.has('lygter')));
      pole.rotation.y = 0.35 * Math.sin(t * 1.9) + 0.1 * Math.sin(t * 5);
    },
  };
};
