import { INK, box, rod, tube } from '../kit.js';
import { addSack } from '../afloat/sack.js';
import { tiers } from '../shared/tones.js';
import { band, shell } from './hull.js';
import { buoyRing, deckPlate, mast, pane } from './ship-parts.js';

const profile = {
  length: 4.1,
  round: 0.3,
  beam: u => 1.5 * (1 - Math.pow(Math.abs(u), u < 0 ? 6 : 10) * 0.24),
  rim: u => 0.62 + 0.22 * Math.pow(Math.abs(u), 5),
  deep: u => 1.15 - 0.55 * Math.pow(Math.abs(u), 6),
};

const paint = tiers([0.4, 0.654], ['#a86a3c', '#8a5a3a', '#6f4830']);

const hull = model => {
  model
    .add(shell(profile, { rows: 14, caps: true }), band(profile, paint), { line: 2.6 })
    .add(
      shell(profile, { rows: 10, columns: 8, scale: 0.95, inward: true, reach: 0.97 }),
      '#a77850',
      { line: 0 },
    );
  deckPlate(profile, 0.34, '#d9a066', model);
};

const freight = model => {
  for (const [y, rows, spread, hidden] of [
    [0.38, [-2.6, -1.65, -0.7, 0.25, 1.2], [-0.82, 0, 0.82], true],
    [0.87, [-2.05, -1.15, -0.25, 0.7], [-0.44, 0.44], false],
    [1.36, [-1.5, -0.55], [0], false],
  ])
    rows.forEach((z, i) =>
      spread.forEach((x, k) => {
        if (hidden && k === 1 && i > 0 && i < 4) return;
        addSack(model, {
          at: [x, y, z],
          turn: ((i * 7 + k * 5) % 5) * 0.12 - 0.24,
          lying: true,
          size: 1.3,
        });
      }),
    );
};

const wheelhouse = model => {
  model
    .add(box(1.9, 1.4, 1.5), (x, y, z, nx) => (Math.abs(nx) > 0.5 ? '#d8c39a' : '#f3dfae'), {
      at: [0, 1.05, 2.95],
      line: 2.2,
    })
    .add(rod(0.12, 0.14, 1, 8), (x, y) => (y > 0.2 ? '#ff632c' : '#4a3d60'), {
      at: [-0.62, 2.45, 3],
      line: 1.8,
    });
  for (let i = 0; i < 6; i++)
    model.add(box(0.38, 0.1, 1.95), i % 2 ? '#fff9ee' : '#ff632c', {
      at: [-0.95 + i * 0.38, 1.84, 2.9],
      turn: [0.1, 0, 0],
      line: 1.4,
    });
  pane(model, [0, 1.3, 2.18], [1.1, 0.42]);
  for (const side of [-1, 1]) {
    pane(model, [side * 0.96, 1.3, 2.95], [0.7, 0.42], Math.PI / 2);
    buoyRing(model, [side * 1.62, 0.35, 1.9], [0, Math.PI / 2, 0], 0.24);
    buoyRing(model, [side * 1.62, 0.35, -1.9], [0, Math.PI / 2, 0], 0.24);
  }
};

const stern = model => {
  model.add(box(0.5, 0.95, 0.05), '#a86a3c', { at: [0.3, 0.86, 3.71], line: 1.6 });
  model
    .add(rod(0.09, 0.09, 0.4, 8), '#4a3d60', { at: [0.7, 0.75, -3.5], line: 1.6 })
    .add(rod(0.09, 0.09, 0.4, 8), '#4a3d60', { at: [-0.7, 0.75, -3.5], line: 1.6 })
    .add(
      tube(
        [
          [-0.7, 0.8, -3.5],
          [0, 0.62, -3.55],
          [0.7, 0.8, -3.5],
        ],
        0.035,
        8,
        5,
      ),
      INK,
      { line: 0 },
    );
  mast(model, 0.95, 3.8, 0.4, 2.3, 0.04);
};

export const pram = {
  length: 8.2,
  flag: [0.95, 1.6, 3.8],
  tones: ['#d1342f', '#fff9ee'],
  funnel: [-0.62, 3.2, 3],
  build(model) {
    hull(model);
    freight(model);
    wheelhouse(model);
    stern(model);
  },
};
