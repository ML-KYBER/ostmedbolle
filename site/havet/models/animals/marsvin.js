import { smoothstep } from '../../../assets/js/core/easing.js';
import { body } from '../shared/loft.js';
import { both, eyes, fin, plate } from './limbs.js';
import { createSwimmer } from './swimmer.js';

const DARK = '#4d5d7b';

const addSkin = (model, form) => {
  model
    .add(
      form.shape,
      (x, y, z) => {
        const turn = form.slope(x, y, z);
        if (turn > 0) return '#5b6d8c';
        return turn > -0.52 ? '#93a5c0' : '#f3f6fa';
      },
      { line: 2.2 },
    )
    .add(
      fin(
        [
          [-0.17, 0],
          [0.02, 0.17],
          [0.09, 0.19],
          [0.13, 0.13],
          [0.2, 0],
        ],
        0.045,
      ),
      DARK,
      { at: [0, 0.27, 0.06], line: 1.8 },
    )
    .add(
      plate(
        both([
          [0, -0.08],
          [0.12, -0.02],
          [0.32, 0.13],
          [0.28, 0.18],
          [0.08, 0.13],
          [0, 0.1],
        ]),
      ),
      DARK,
      { at: [0, 0, 0.92], line: 1.8 },
    );
};

const addFlippers = model => {
  for (const side of [-1, 1])
    model.add(
      plate(
        [
          [0, -0.07],
          [0.2, 0.08],
          [0.22, 0.16],
          [0.12, 0.13],
          [0, 0.06],
        ],
        side,
      ),
      DARK,
      { at: [side * 0.2, -0.14, -0.5], turn: [0, 0, -side * 0.5], line: 1.6 },
    );
};

const addGills = (model, form) => {
  for (const turn of [-0.3, Math.PI + 0.3])
    for (const [z, wide] of [
      [-0.82, 0.05],
      [-0.75, 0.045],
      [-0.68, 0.03],
    ]) {
      const [x, y] = form.point(z, turn);
      model.add(
        plate(
          [
            [0, -0.05],
            [wide * 0.4, 0],
            [0, 0.05],
            [-wide * 0.4, 0],
          ],
          1,
          { depth: 0.012 },
        ),
        DARK,
        {
          at: [x * 1.02, y - 0.012, z],
          line: 0,
        },
      );
    }
};

const build = model => {
  const form = body(
    [
      [-0.95, -0.03, 0.001, 0.001],
      [-0.92, -0.02, 0.085, 0.09, 0.07],
      [-0.82, 0, 0.165, 0.18, 0.14],
      [-0.6, 0, 0.245, 0.26, 0.22],
      [-0.25, 0, 0.29, 0.31, 0.28],
      [0.1, 0, 0.26, 0.29, 0.26],
      [0.45, 0, 0.165, 0.2, 0.18],
      [0.72, 0, 0.075, 0.12, 0.1],
      [0.92, 0, 0.025, 0.05, 0.04],
    ],
    { sides: 12 },
  );
  addSkin(model, form);
  addFlippers(model);
  addGills(model, form);
  eyes(model, form, -0.76, 0.12, 0.028);
};

const motion = (weights, frame) => {
  let time = 0;
  frame.angle = s => {
    const beat = 0.42 * weights.svoem + 0.3 * weights.dyk + 0.16 * weights.spring;
    return (
      beat * smoothstep(-0.3, 0.9, s) * Math.sin(time * 5.2 - s * 2.4) -
      s * (0.58 * weights.spring + 0.5 * weights.dyk + 0.12 * weights.svoem)
    );
  };
  return t => {
    time = t;
    frame.pitch = -0.75 * weights.dyk + 0.07 * weights.svoem * Math.sin(t * 2.1);
    frame.lift = 0.05 * weights.svoem * Math.sin(t * 2.1 + 1);
  };
};

export const marsvin = () =>
  createSwimmer({
    length: 1.95,
    poses: ['svoem', 'spring', 'dyk'],
    from: -0.95,
    to: 1.05,
    build,
    motion,
    anchors: { svoem: [0, -0.1, 0], spring: [0, 0, 0], dyk: [0.1, -0.12, 0] },
  });
