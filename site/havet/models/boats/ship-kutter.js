import { THREE, INK, ball, box, rod, tube } from '../kit.js';
import { tiers } from '../shared/tones.js';
import { band, shell } from './hull.js';
import { buoyRing, deckPlate, mast, pane, porthole, railing } from './ship-parts.js';

const profile = {
  length: 3.6,
  round: 0.5,
  beam: u => 1.25 * (1 - Math.pow(Math.abs(u), u < 0 ? 2.4 : 5) * (u < 0 ? 0.95 : 0.34)),
  rim: u => 1.05 + (u < 0 ? 0.75 : 0.2) * u * u,
  deep: u => 1.7 - (u < 0 ? 0.45 : 0.25) * u * u,
};

const paint = tiers([0.38, 0.654], ['#fff0a8', '#3f9b6b', '#d14e32']);

const curl = model => {
  const points = Array.from({ length: 12 }, (_, i) => {
    const angle = (i / 11) * Math.PI * 2.7;
    const reach = 0.5 - i * 0.036;
    return [Math.cos(angle) * reach, 1.98 + Math.sin(angle) * reach, -0.35];
  });
  model.add(tube(points, 0.12, 22, 6), '#fff0a8', { line: 1.8 });
};

const hull = model => {
  model
    .add(shell(profile, { rows: 16, caps: true }), band(profile, paint), { line: 2.6 })
    .add(
      shell(profile, { rows: 12, columns: 8, scale: 0.94, inward: true, reach: 0.97 }),
      '#d8cf9a',
      { line: 0 },
    );
  deckPlate(profile, 0.74, '#c98f52', model);
};

const deckhouse = model => {
  model
    .add(box(1.5, 0.3, 1.5), '#8a5a3a', { at: [0, 0.9, -0.35], line: 1.8 })
    .add(box(1.25, 0.72, 1.2), (x, y, z, nx, ny) => (ny > 0.5 ? '#fff0a8' : '#ffe27f'), {
      at: [0, 1.36, -0.35],
      turn: [0, 0.08, 0],
      line: 2,
    })
    .add(box(1.5, 1.55, 1.3), (x, y, z, nx) => (Math.abs(nx) > 0.5 ? '#efe4cd' : '#fff9ee'), {
      at: [0, 1.5, 1.7],
      line: 2.2,
    })
    .add(box(1.85, 0.14, 1.7), '#3f9b6b', { at: [0, 2.34, 1.7], turn: [0.05, 0, 0], line: 2 })
    .add(rod(0.11, 0.13, 1.1, 8), (x, y) => (y > 0.25 ? '#ff632c' : '#4a3d60'), {
      at: [0.45, 2.9, 1.9],
      line: 1.8,
    })
    .add(ball(0.13, 8, 6), '#ffe27f', { at: [-0.45, 2.55, 1.2], line: 1.4, lamp: true });
  curl(model);
  pane(model, [-0.36, 1.78, 1.04], [0.46, 0.44]);
  pane(model, [0.36, 1.78, 1.04], [0.46, 0.44]);
  model.add(box(0.55, 1.05, 0.05), '#a86a3c', { at: [0, 1.28, 2.36], line: 1.6 });
};

const sides = model => {
  for (const side of [-1, 1]) {
    pane(model, [side * 0.76, 1.78, 1.7], [0.5, 0.44], Math.PI / 2);
    for (const z of [-1.1, 0.1, 1.3]) porthole(model, [side * 1.26, 0.58, z], 0.1, side);
    model.add(ball(0.2, 8, 6), '#ff632c', {
      at: [side * 1.3, 0.75, 2.3],
      scale: [0.8, 1.2, 0.8],
      line: 1.6,
    });
  }
  buoyRing(model, [0.42, 1.85, 2.38], [0, 0, 0], 0.17);
};

const rigging = model => {
  mast(model, 0, -1.55, 0.7, 4.3, 0.08);
  model
    .add(rod(0.045, 0.045, 2.5, 6), '#8a5a3a', {
      at: [0, 2.75, -0.6],
      turn: [1.05, 0, 0],
      line: 1.6,
    })
    .add(rod(0.012, 0.012, 1.15, 4), INK, { at: [0, 2.8, 0.45], line: 0 })
    .add(
      tube(
        [
          [0, 4.2, -1.55],
          [0, 3.8, -0.6],
          [0, 3.36, 0.45],
        ],
        0.014,
        3,
        4,
      ),
      INK,
      { line: 0 },
    )
    .add(
      tube(
        [
          [0, 4.2, -1.55],
          [0, 3, -2.5],
          [0, 1.8, -3.5],
        ],
        0.014,
        3,
        4,
      ),
      INK,
      { line: 0 },
    )
    .add(new THREE.TorusGeometry(0.09, 0.03, 5, 9, 4.4), '#97a1b6', {
      at: [0, 2.2, 0.45],
      line: 1.4,
    });
  railing(model, profile, -3, -1.4, 1.35, 3);
  mast(model, 0, 3.4, 0.8, 2.35, 0.04);
};

export const kutter = {
  length: 7.2,
  flag: [0, 1.7, 3.4],
  tones: ['#d1342f', '#fff9ee'],
  funnel: [0.45, 3.7, 1.9],
  build(model) {
    hull(model);
    deckhouse(model);
    sides(model);
    rigging(model);
  },
};
