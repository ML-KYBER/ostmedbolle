import { THREE, INK, ball, rod } from '../kit.js';
import { loft } from '../shared/loft.js';

const duck = (model, [x, y, z]) => {
  const yellow = '#ffd23f';
  model
    .add(ball(0.17, 10, 7), yellow, { at: [x, y + 0.13, z], scale: [0.95, 0.75, 1.2], line: 1.8 })
    .add(ball(0.115, 10, 7), yellow, { at: [x, y + 0.34, z - 0.1], line: 1.8 })
    .add(new THREE.ConeGeometry(0.05, 0.12, 6), '#ff632c', {
      at: [x, y + 0.32, z - 0.24],
      turn: [-Math.PI / 2, 0, 0],
      scale: [1.3, 1, 0.6],
      line: 1.4,
    })
    .add(new THREE.ConeGeometry(0.07, 0.14, 6), yellow, {
      at: [x, y + 0.2, z + 0.2],
      turn: [0.9, 0, 0],
      line: 1.6,
    })
    .add(rod(0.1, 0.12, 0.06, 8), '#8a5a3a', { at: [x, y - 0.02, z], line: 1.4 });
  for (const side of [-1, 1])
    model.add(ball(0.018, 5, 4), INK, { at: [x + side * 0.085, y + 0.37, z - 0.17], line: 0 });
};

const STEPS = 12;

const slice = ([x, y, z], step) => {
  const share = step / STEPS;
  const angle = Math.PI * (0.02 + 0.96 * share);
  const thick = 0.03 + 0.1 * Math.sin(Math.PI * share) * (1.12 - 0.24 * ((step % 3) / 2));
  return Array.from({ length: 8 }, (_, i) => {
    const turn = (i / 8) * Math.PI * 2;
    const reach = 0.2 + Math.cos(turn) * thick;
    return [
      x + Math.cos(angle) * reach,
      y + 0.06 + Math.sin(angle) * reach,
      z + Math.sin(turn) * thick,
    ];
  });
};

const croissant = (model, [x, y, z]) => {
  const rings = Array.from({ length: STEPS + 1 }, (_, i) => slice([x, y, z], i));
  model
    .add(
      loft(rings, { caps: true }),
      (px, py) => {
        const share = Math.atan2(py - y - 0.06, px - x) / Math.PI;
        return Math.floor(share * STEPS) % 3 === 2 ? '#b9692b' : '#eaa552';
      },
      { line: 1.8 },
    )
    .add(rod(0.08, 0.12, 0.08, 8), '#8a5a3a', { at: [x, y, z], line: 1.4 });
};

export const figures = { ingen: () => {}, and: duck, croissant };
