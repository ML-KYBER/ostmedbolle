import { THREE, INK, ball, rod } from '../kit.js';
import { loft } from './forms.js';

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

const croissant = (model, [x, y, z]) => {
  const steps = 12,
    rings = Array.from({ length: steps + 1 }, (_, i) => {
      const s = i / steps,
        angle = Math.PI * (0.02 + 0.96 * s),
        thick = 0.03 + 0.1 * Math.sin(Math.PI * s) * (1.12 - 0.24 * ((i % 3) / 2));
      return Array.from({ length: 8 }, (_, k) => {
        const turn = (k / 8) * Math.PI * 2,
          reach = 0.2 + Math.cos(turn) * thick;
        return [
          x + Math.cos(angle) * reach,
          y + 0.06 + Math.sin(angle) * reach,
          z + Math.sin(turn) * thick,
        ];
      });
    });
  model
    .add(
      loft(rings, { caps: true }),
      (px, py) => {
        const share = Math.atan2(py - y - 0.06, px - x) / Math.PI;
        return Math.floor(share * steps) % 3 === 2 ? '#b9692b' : '#eaa552';
      },
      { line: 1.8 },
    )
    .add(rod(0.08, 0.12, 0.08, 8), '#8a5a3a', { at: [x, y, z], line: 1.4 });
};

export const figures = { ingen: () => {}, and: duck, croissant };
