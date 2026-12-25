import { tube } from '../kit.js';

const HOOP = [0.86, 1.62, 1.02];
const RING = Array.from({ length: 8 }, (_, i) => {
  const angle = (i / 8) * Math.PI * 2;
  return [Math.cos(angle) * 0.27, Math.sin(angle) * 0.33];
});

const frame = model => {
  model
    .add(
      tube(
        [
          [0.5, 0.28, 0.72],
          [0.62, 0.75, 0.82],
          [0.76, 1.3, 0.94],
        ],
        0.026,
        3,
        5,
      ),
      '#a86a3c',
      {
        line: 1.6,
      },
    )
    .add(
      tube(
        RING.map(([x, y]) => [HOOP[0] + x, HOOP[1] + y, HOOP[2]]),
        0.022,
        14,
        4,
        true,
      ),
      '#8a5a3a',
      {
        line: 1.4,
      },
    );
};

const mesh = model => {
  for (const [x, y] of RING)
    model.add(
      tube(
        [
          [HOOP[0] + x, HOOP[1] + y, HOOP[2]],
          [HOOP[0] + x * 0.75, HOOP[1] + y * 0.7 - 0.08, HOOP[2] + 0.24],
          [HOOP[0] + 0.05, HOOP[1] - 0.24, HOOP[2] + 0.46],
        ],
        0.009,
        3,
        3,
      ),
      '#fff9ee',
      { line: 0 },
    );
  for (const [size, back, drop] of [
    [0.86, 0.14, 0.05],
    [0.6, 0.3, 0.13],
  ])
    model.add(
      tube(
        RING.map(([x, y]) => [
          HOOP[0] + x * size + 0.01,
          HOOP[1] + y * size - drop,
          HOOP[2] + back,
        ]),
        0.009,
        10,
        4,
        true,
      ),
      '#fff9ee',
      { line: 0 },
    );
};

export const addNet = model => {
  frame(model);
  mesh(model);
};
