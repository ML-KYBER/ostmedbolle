import { INK, ball, box, createModel, lathe, rod, shapeFrom, slab } from '../kit.js';
import { pairs, spar, within } from './shapes.js';
import { gull } from './props.js';

export const FLOOR = 0.6;

const hat = (model, at, tone, band) => {
  const stand = within(model, { at });
  stand.add(rod(0.34, 0.34, 0.05, 11), tone, { line: 1.4 });
  stand.add(
    lathe(pairs([0.22, 0, 0.21, 0.1, 0.2, 0.2, 0.12, 0.3, 0, 0.31]), 9),
    (x, y) => (y < 0.1 ? band : tone),
    { line: 1.4 },
  );
};

const counter = model => {
  model.add(box(3.5, 1.02, 0.16), '#d14e32', { at: [0.25, FLOOR + 0.51, 0.95], line: 2 });
  for (let i = 0; i < 6; i++)
    model.add(box(0.05, 0.98, 0.18), '#a93a24', {
      at: [-1.2 + i * 0.58, FLOOR + 0.5, 0.96],
      line: 0,
    });
  model.add(box(3.9, 0.12, 0.7), '#e3b078', { at: [0.25, FLOOR + 1.06, 1.05], line: 1.8 });
};

const shelves = model => {
  model.add(box(3.5, 2.3, 0.14), '#4a3d60', { at: [0.25, FLOOR + 1.15, -1.1], line: 1.8 });
  for (const y of [1.25, 1.85])
    model.add(box(3.2, 0.09, 0.4), '#a86a3c', { at: [0.25, FLOOR + y, -0.85], line: 1.2 });
  for (const x of [-1.5, 2])
    for (const [z, tall] of [
      [-1.1, 3.1],
      [1.1, 2.7],
    ])
      model.add(box(0.13, tall, 0.13), '#fff9ee', { at: [x, FLOOR + tall / 2, z], line: 1.6 });
};

const awning = model => {
  for (let i = 0; i < 7; i++)
    model.add(
      slab(
        shapeFrom(pairs([-1.45, 2.95, 1.55, 2.38, 1.72, 2.1, 1.64, 1.88, 1.5, 2.16, -1.45, 2.8])),
        0.62,
      ).rotateY(-Math.PI / 2),
      i % 2 ? '#fff9ee' : '#ff632c',
      { at: [-1.61 + i * 0.62, FLOOR + 0.4, 0], line: 2 },
    );
};

const jars = model => {
  ['#ffb43f', '#7cc8f2', '#8fcf9a'].forEach((tone, i) =>
    model.add(lathe(pairs([0, 0, 0.18, 0, 0.2, 0.3, 0.12, 0.4, 0, 0.42]), 8), tone, {
      at: [-0.9 + i * 0.75, FLOOR + 1.34 - 0.04, -0.82],
      line: 1.4,
    }),
  );
};

const hats = model => {
  hat(model, [1.45, FLOOR + 1.32, -0.78], '#ffd83f', '#ffb43f');
  hat(model, [-0.9, FLOOR + 1.93, -0.78], '#4a3d60', '#ffb43f');
  hat(model, [1.3, FLOOR + 1.93, -0.78], '#d14e32', '#fff9ee');
};

const counterGoods = model => {
  model.add(rod(0.36, 0.36, 0.3, 11), (x, y, z, nx, ny) => (ny > 0.5 ? '#ffd27a' : '#ffb43f'), {
    at: [1.4, FLOOR + 1.27, 1.05],
    line: 1.6,
  });
  for (let i = 0; i < 3; i++)
    model.add(lathe(pairs([0, 0, 0.2, 0.02, 0.24, 0.1, 0.18, 0.2, 0, 0.25]), 8), '#d98a3d', {
      at: [-0.95 + i * 0.42, FLOOR + 1.12, 1.08],
      line: 1.4,
    });
};

const keeper = model => {
  gull(model, { at: [0.42, FLOOR + 0.8, 0], scale: 1.05 });
  model.add(rod(0.26, 0.28, 0.12, 9), '#fff9ee', { at: [0.42, FLOOR + 2.08, 0.38], line: 1.4 });
  model.add(rod(0.2, 0.2, 0.05, 9), '#2f3f73', { at: [0.42, FLOOR + 2, 0.45], line: 0 });
};

export const addStall = model => {
  counter(model);
  shelves(model);
  awning(model);
  jars(model);
  hats(model);
  counterGoods(model);
  keeper(model);
};

export const hangingGoods = () => {
  const goods = createModel(),
    strings = [
      [-1.15, '#d14e32'],
      [-0.62, null],
      [1.15, '#7cc8f2'],
      [1.62, '#ffb43f'],
    ];
  for (const [x, tone] of strings) {
    goods.add(spar([x, 0, 0], [x, -0.32, 0], 0.018, 0.018, 3), INK, { line: 0 });
    if (tone) goods.add(ball(0.16, 8, 6).scale(1, 1.25, 1), tone, { at: [x, -0.5, 0], line: 1.4 });
    else
      goods.add(slab(shapeFrom(pairs([-0.24, 0, 0.24, 0, 0.24, 0.24])), 0.14), '#ffb43f', {
        at: [x, -0.56, 0],
        line: 1.4,
      });
  }
  const hanging = goods.build();
  hanging.position.set(0.1, FLOOR + 2.5, 1.5);
  return hanging;
};
