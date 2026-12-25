import { createModel, rod, shapeFrom } from '../kit.js';
import { cloth } from './cloth.js';
import { sheet } from '../shared/sheet.js';

const LONG = 0.86;
const outline = [
  [0, -0.19],
  [LONG, -0.03],
  [LONG, 0.03],
  [0, 0.19],
];
const tones = {
  roed: () => '#d14e32',
  stribet: x => (Math.floor(x / (LONG / 5)) % 2 ? '#fff9ee' : '#ff632c'),
};

export const createPennant = id => {
  const group = createModel()
      .add(
        sheet(shapeFrom(outline), {
          reach: 0.24,
          depth: 0.03,
          cuts: [1, 2, 3, 4].map(i => [1, 0, (i * LONG) / 5]),
        }),
        tones[id],
        { at: [0.05, 0, 0], line: 1.8 },
      )
      .add(rod(0.02, 0.02, 0.46, 5), '#8a5a3a', { at: [0.03, 0, 0], line: 1.2 })
      .build(),
    state = { time: 0, wind: 0 },
    bend = cloth(group, x =>
      x < 0.06
        ? 0
        : (x / LONG) *
          (0.05 + 0.05 * state.wind) *
          Math.sin(x * 8 - state.time * (6 + 4 * state.wind)),
    );
  return {
    group,
    update(time, wind) {
      state.time = time;
      state.wind = wind;
      bend();
    },
  };
};
