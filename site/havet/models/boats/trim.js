import { THREE, INK, box, rod, tube, shapeFrom } from '../kit.js';
import { sheet } from '../shared/sheet.js';

export const MAST = { z: -0.5, top: 3.42 };
export const FLOOR = 0.22;
export const DECK = 0.46;

const lying = (points, depth) => {
  const shape = sheet(shapeFrom(points), { depth });
  shape.rotateX(-Math.PI / 2);
  return shape;
};

const across = ({ beam, length }, z) => beam(z / length) * 0.88;

const deckOf = (profile, from, to) => {
  const stops = [0, 0.33, 0.67, 1].map(s => from + (to - from) * s);
  return lying(
    [
      ...stops.map(z => [across(profile, z), -z]),
      ...stops.toReversed().map(z => [-across(profile, z), -z]),
    ],
    0.05,
  );
};

const inside = ({ beam, rim, deep, length, round = 0.72 }, z, y) => {
  const u = z / length;
  const share = Math.min(1, Math.max(0, (rim(u) - y) / deep(u))) ** 1.25;
  return beam(u) * (1 - share * share) ** (round / 2) * 0.9;
};

const plankEnd = (profile, x, from, step) => {
  let z = from;
  while (Math.abs(z) < 1.35 && inside(profile, z + step, FLOOR - 0.05) > Math.abs(x) + 0.1)
    z += step;
  return z;
};

const ROPE = '#e6cd96';

const floor = (model, profile) => {
  for (const x of [-0.46, -0.23, 0, 0.23, 0.46]) {
    const back = plankEnd(profile, x, 0.2, 0.05);
    const ahead = Math.max(-0.62, plankEnd(profile, x, 0, -0.05));
    model.add(box(0.21, 0.05, back - ahead), x === 0.23 || x === -0.46 ? '#c98f52' : '#d9a066', {
      at: [x, FLOOR - 0.025, (back + ahead) / 2],
      line: 1.4,
    });
  }
  const sole = [-0.62, -0.1, 0.4, 0.9, 1.2];
  model.add(
    lying(
      [
        ...sole.map(z => [inside(profile, z, FLOOR - 0.06), -z]),
        ...sole.toReversed().map(z => [-inside(profile, z, FLOOR - 0.06), -z]),
      ],
      0.05,
    ),
    '#8a5a3a',
    { at: [0, FLOOR - 0.06, 0], line: 0 },
  );
};

const decks = (model, profile) => {
  const front = -profile.length * 0.86;
  model
    .add(deckOf(profile, front, -0.6), '#c98f52', { at: [0, DECK - 0.025, 0], line: 1.8 })
    .add(deckOf(profile, 1.2, 1.44), '#a86a3c', { at: [0, DECK + 0.02, 0], line: 1.8 });
  for (const x of [-0.3, -0.1, 0.1, 0.3])
    model.add(box(0.012, 0.004, x * x > 0.05 ? 0.5 : 0.8), INK, {
      at: [x, DECK + 0.003, x * x > 0.05 ? -0.88 : -1.02],
      line: 0,
    });
};

const coil = model => {
  for (const [y, size] of [
    [DECK + 0.08, 0.15],
    [DECK + 0.14, 0.12],
  ])
    model.add(new THREE.TorusGeometry(size, 0.035, 4, 11), ROPE, {
      at: [-0.3, y, 1.32],
      turn: [Math.PI / 2, 0, 0],
      line: 1.4,
    });
};

const mast = model => {
  model
    .add(rod(0.045, 0.07, MAST.top - 0.1, 8), '#a86a3c', {
      at: [0, (MAST.top + 0.1) / 2, MAST.z],
      line: 1.8,
    })
    .add(rod(0.1, 0.12, 0.1, 8), '#8a5a3a', { at: [0, DECK + 0.05, MAST.z], line: 1.4 })
    .add(new THREE.SphereGeometry(0.08, 10, 7), '#ffb43f', {
      at: [0, MAST.top + 0.04, MAST.z],
      line: 1.6,
    });
};

const stays = (model, profile, hook) => {
  const stay = (from, to) =>
    model.add(tube([from, from.map((v, i) => (v + to[i]) / 2), to], 0.009, 2, 4), INK, { line: 0 });
  stay([0, MAST.top - 0.12, MAST.z], [hook[0], hook[1], hook[2] + 0.06]);
  stay([0, MAST.top - 0.12, MAST.z], [across(profile, -0.15), profile.rim(-0.1) + 0.06, -0.15]);
};

const lifebuoy = (model, profile) => {
  const side = 0.42;
  model.add(
    new THREE.TorusGeometry(0.2, 0.08, 6, 16),
    (x, y) => (Math.abs(Math.atan2(y, x) % (Math.PI / 2)) < 0.4 ? '#fff9ee' : '#d98a3d'),
    {
      at: [profile.beam(side / profile.length) + 0.13, 0.4, side],
      turn: [0.1, Math.PI / 2 - 0.12, 0],
      line: 1.8,
    },
  );
};

export const addTrim = (model, { profile, spots }) => {
  floor(model, profile);
  decks(model, profile);
  coil(model);
  mast(model);
  stays(model, profile, spots.hook);
  lifebuoy(model, profile);
};
