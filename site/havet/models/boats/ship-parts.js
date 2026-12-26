import { THREE, INK, box, rod, shapeFrom } from '../kit.js';
import { patch } from '../shared/loft.js';
import { sheet } from '../shared/sheet.js';

export const deckPlate = ({ length, beam }, height, tone, model) => {
  const stops = Array.from({ length: 9 }, (_, i) => (-1 + i / 4) * 0.95);
  const shape = sheet(
    shapeFrom([
      ...stops.map(along => [beam(along) * 0.92, -along * length]),
      ...stops.toReversed().map(along => [-beam(along) * 0.92, -along * length]),
    ]),
    { depth: 0.08 },
  );
  shape.rotateX(-Math.PI / 2);
  model.add(shape, tone, { at: [0, height, 0], line: 1.6 });
};

export const porthole = (model, [x, y, z], size = 0.16, side = 1) =>
  model
    .add(patch(size * 1.35, 10), '#97a1b6', {
      at: [x, y, z],
      turn: [0, (side * Math.PI) / 2, 0],
      line: 0,
    })
    .add(patch(size, 10), '#ffe9a8', {
      at: [x + side * 0.012, y, z],
      turn: [0, (side * Math.PI) / 2, 0],
      line: 0,
      lamp: true,
    });

export const pane = (model, at, [wide, tall], turn = 0) =>
  model.add(box(wide, tall, 0.04), '#ffe9a8', {
    at,
    turn: [0, turn, 0],
    line: 1.4,
    lamp: true,
  });

export const cheeseWheel = (model, [x, y, z], turn, wax = '#d14e32', size = 0.62) => {
  model.add(
    rod(size, size, 0.46, 16),
    (px, py, pz, nx, ny) => (Math.abs(ny) > 0.7 ? '#ffb43f' : wax),
    {
      at: [x, y, z],
      turn,
      line: 1.8,
    },
  );
};

export const mast = (model, x, z, from, to, thick = 0.05) =>
  model.add(rod(thick * 0.7, thick, to - from, 7), '#a86a3c', {
    at: [x, (from + to) / 2, z],
    line: 1.6,
  });

export const buoyRing = (model, at, turn, size = 0.26) =>
  model.add(
    new THREE.TorusGeometry(size, size * 0.36, 5, 12),
    (x, y) => (Math.abs(Math.atan2(y, x) % (Math.PI / 2)) < 0.4 ? '#fff9ee' : '#ff632c'),
    { at, turn, line: 1.6 },
  );

export const railing = (model, { length, beam }, from, to, height, posts = 6) => {
  for (const side of [-1, 1])
    for (let i = 0; i < posts; i++) {
      const sideAt = z => side * beam(z / length) * 0.93;
      const z = from + ((to - from) * i) / (posts - 1);
      const next = from + ((to - from) * (i + 1)) / (posts - 1);
      model.add(rod(0.025, 0.025, 0.5, 4), INK, { at: [sideAt(z), height + 0.25, z], line: 0 });
      if (i < posts - 1)
        model.add(
          box(0.04, 0.04, Math.hypot(next - z, sideAt(next) - sideAt(z)) + 0.04),
          '#fff9ee',
          {
            at: [(sideAt(z) + sideAt(next)) / 2, height + 0.5, (z + next) / 2],
            turn: [0, Math.atan2(sideAt(next) - sideAt(z), next - z), 0],
            line: 1.2,
          },
        );
    }
};
