import { INK, ball, box, lathe, rod, shapeFrom, slab, tube } from '../kit.js';
import { TAU, spar, within, pairs } from './shapes.js';

const WOODS = ['#d9a066', '#e3b078', '#cf9459'];

export const jetty = (model, { x = 0, from, to, y = 1.1, width = 2.4, posts = 3 }) => {
  const count = Math.round((to - from) / 0.88);
  const step = (to - from) / count;
  for (let i = 0; i < count; i++)
    model.add(box(width + 0.22 * Math.sin(i * 2.7), 0.16, step * 0.93), WOODS[(i * 2) % 3], {
      at: [x + 0.06 * Math.sin(i * 4), y - 0.08, from + step * (i + 0.5)],
      turn: [0, 0.025 * Math.sin(i * 3.1), 0],
      line: 1.4,
    });
  for (const side of [-1, 1]) {
    model.add(box(0.18, 0.24, to - from), '#8a5a3a', {
      at: [x + side * width * 0.4, y - 0.27, (from + to) / 2],
      line: 0,
    });
    for (let i = 0; i < posts; i++) {
      const z = to - 0.4 - (i * (to - from - 0.8)) / Math.max(1, posts - 1);
      const top = y + (i ? 0.25 : 0.85) + 0.1 * side;
      model.add(
        rod(0.17, 0.21, top + 1.6, 6),
        (px, py) => (py > (top + 1.6) / 2 - 0.16 ? '#c98f55' : '#a86a3c'),
        { at: [x + side * (width / 2 + 0.12), (top - 1.6) / 2, z], line: 1.8 },
      );
    }
  }
};

export const bollard = (model, at, size = 1) =>
  model.add(
    lathe(pairs([0.24, 0, 0.15, 0.1, 0.15, 0.55, 0.27, 0.62, 0.22, 0.82, 0, 0.84]), 7),
    '#4a3d60',
    { at, scale: size, line: 1.6 },
  );

export const barrel = (model, place) =>
  model.add(
    lathe(
      pairs([
        0, 0, 0.32, 0, 0.38, 0.23, 0.4, 0.34, 0.43, 0.6, 0.4, 0.92, 0.38, 0.98, 0.32, 1.2, 0, 1.2,
      ]),
      10,
    ),
    (x, y) => ((y > 0.24 && y < 0.32) || (y > 0.91 && y < 0.99) ? '#4a3d60' : '#a86a3c'),
    { line: 1.8, ...place },
  );

export const crate = (model, place, tone = '#d9a066') => {
  const chest = within(model, place);
  chest.add(box(1, 0.8, 1), tone, { at: [0, 0.4, 0], line: 1.8 });
  for (const y of [0.12, 0.68])
    for (const [turn, sx, sz] of [
      [0, 0, 0.52],
      [Math.PI / 2, 0.52, 0],
    ])
      chest.add(box(1.08, 0.15, 0.07), '#a86a3c', {
        at: [sx, y, sz],
        turn: [0, turn, 0],
        line: 1.2,
      });
};

export const sack = (model, place, tone = '#f3e6c8') => {
  const bag = within(model, place);
  bag.add(
    lathe(pairs([0, 0, 0.42, 0.04, 0.45, 0.5, 0.24, 0.84, 0.12, 0.92]), 7),
    (x, y) => (y > 0.78 ? '#d9c08e' : tone),
    { line: 1.8 },
  );
  bag.add(rod(0.22, 0.09, 0.2, 6), tone, { at: [0, 1, 0], line: 1.4 });
};

export const lifebuoy = (model, place) => {
  const buoy = within(model, place);
  const points = Array.from({ length: 12 }, (_, i) => [
    Math.cos((i / 12) * TAU) * 0.4,
    Math.sin((i / 12) * TAU) * 0.4,
    0,
  ]);
  buoy.add(
    tube(points, 0.14, 12, 5, true),
    (x, y) => (Math.abs(Math.sin(Math.atan2(y, x) * 2)) < 0.42 ? '#fff9ee' : '#ff632c'),
    { line: 1.8 },
  );
};

export const lantern = (model, place) => {
  const light = within(model, place);
  light.add(rod(0.2, 0.14, 0.42, 6), '#ffe9a8', { at: [0, 0.29, 0], line: 1.6, lamp: true });
  light.add(rod(0.17, 0.2, 0.09, 6), '#4a3d60', { at: [0, 0.05, 0], line: 1.2 });
  light.add(rod(0.03, 0.3, 0.2, 6), '#4a3d60', { at: [0, 0.6, 0], line: 1.4 });
};

export const gull = (model, place, { body = '#fff9ee', wing = '#a9b2c4', tip = INK } = {}) => {
  const seagull = within(model, place);
  const belly = lathe(pairs([0, -0.62, 0.26, -0.2, 0.28, 0.1, 0.2, 0.32, 0, 0.42]), 8).rotateX(
    -Math.PI / 2 + 0.12,
  );
  seagull.add(belly, body, { at: [0, 0.55, 0], line: 1.8 });
  seagull.add(rod(0.12, 0.17, 0.34, 7), body, { at: [0, 0.78, 0.3], turn: [0.35, 0, 0], line: 0 });
  seagull.add(ball(0.19, 7, 5), body, { at: [0, 1, 0.38], line: 1.8 });
  seagull.add(rod(0.01, 0.055, 0.34, 4), '#ffb43f', {
    at: [0, 0.96, 0.66],
    turn: [Math.PI / 2 + 0.15, 0, 0],
    line: 1.2,
  });
  for (const side of [-1, 1]) {
    seagull.add(ball(0.035, 4, 3), INK, { at: [side * 0.13, 1.05, 0.5], line: 0 });
    seagull.add(rod(0.025, 0.025, 0.34, 4), '#ff9d2e', { at: [side * 0.1, 0.16, 0.04], line: 0.8 });
    seagull.add(ball(1, 7, 4), (x, y, z) => (z < -0.55 ? tip : wing), {
      at: [side * 0.24, 0.6, -0.32],
      turn: [-0.1, side * 0.12, 0],
      scale: [0.08, 0.19, 0.68],
      line: 1.4,
    });
  }
};

export const tuft = (model, at, size = 1, tone = '#5fa873') => {
  for (let i = 0; i < 3; i++) {
    const angle = i * 2.2 + at[0];
    const out = 0.32 * size;
    model.add(
      spar(
        at,
        [
          at[0] + Math.cos(angle) * out,
          at[1] + size * (0.7 + 0.1 * i),
          at[2] + Math.sin(angle) * out,
        ],
        0.09 * size,
        0.005,
        3,
      ),
      tone,
      { line: 1.2 },
    );
  }
};

export const pane = (model, { at, width, height, turn = 0, lamp = false, frame = '#fff9ee' }) => {
  const casement = within(model, { at, turn: [0, turn, 0] });
  casement.add(box(width, height, 0.12), frame, { line: 1.4 });
  casement.add(box(width * 0.76, height * 0.8, 0.16), lamp ? '#ffe08a' : '#5b6d8c', {
    lamp,
    line: 0,
  });
  casement.add(box(width * 0.09, height * 0.8, 0.2), frame, { line: 0 });
  casement.add(box(width * 0.76, height * 0.08, 0.2), frame, { line: 0 });
};

export const arch = (width, height) => {
  const half = width / 2;
  const points = [
    [-half, 0],
    [half, 0],
  ];
  for (let i = 0; i <= 8; i++) {
    const angle = (i / 8) * Math.PI;
    points.push([Math.cos(angle) * half, height - half + Math.sin(angle) * half]);
  }
  return shapeFrom(points);
};

export const pennant = (length, tall, depth = 0.05) =>
  slab(
    shapeFrom([
      [0, 0],
      [length, tall * 0.42],
      [0, tall],
    ]),
    depth,
  );

export const gable = (
  model,
  { at, turn = 0, width, depth, wall, roof, walls, roofs, over = 0.35 },
) => {
  const house = within(model, { at, turn: [0, turn, 0] });
  const half = width / 2;
  house.add(
    slab(
      shapeFrom([
        [-half, 0],
        [half, 0],
        [half, wall],
        [0, wall + roof],
        [-half, wall],
      ]),
      depth,
    ),
    walls,
    { line: 2 },
  );
  const slope = Math.hypot(half, roof);
  const lean = Math.atan2(roof, half);
  const long = slope + over;
  for (const side of [-1, 1])
    house.add(box(long, 0.22, depth + over * 2), roofs, {
      at: [
        side * (half - (long / 2) * Math.cos(lean) + over * Math.cos(lean)),
        wall + (long / 2) * Math.sin(lean) - over * Math.sin(lean) + 0.1,
        0,
      ],
      turn: [0, 0, -side * lean],
      line: 2,
    });
  return house;
};
