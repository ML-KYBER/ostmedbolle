import { rock } from '../kit.js';
import { facet, land, pairs } from './shapes.js';

export const reach = angle => 1 + 0.07 * Math.sin(angle * 3 + 1) + 0.05 * Math.sin(angle * 7);

const shoreTone = (x, y, z, nx, ny) => {
  if (ny > 0.8) return '#c3cad8';
  return y < 0.35 ? '#8791a8' : '#a9b2c4';
};

const shore = model => {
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
    shoreTone,
    { line: 2.4 },
  );
};

const ledge = model => {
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
};

const turf = model => {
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
};

const boulders = model => {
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

export const island = model => {
  shore(model);
  ledge(model);
  turf(model);
  boulders(model);
};
