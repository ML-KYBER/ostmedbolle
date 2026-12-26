import { smoothstep } from '../../../assets/js/core/easing.js';
import { rod } from '../kit.js';
import { body } from '../shared/loft.js';
import { eyes, fin } from './limbs.js';
import { createSwimmer } from './swimmer.js';

const build = model => {
  const form = body(
    [
      [-0.4, 0, 0.012, 0.012],
      [-0.34, 0, 0.035, 0.04, 0.035],
      [-0.24, 0, 0.05, 0.058, 0.055],
      [0, 0, 0.056, 0.064, 0.064],
      [0.35, 0, 0.048, 0.056, 0.056],
      [0.6, 0, 0.018, 0.028, 0.028],
      [0.66, 0, 0.012, 0.022, 0.022],
    ],
    { sides: 10 },
  );
  model.add(
    form.shape,
    (x, y, z) => {
      const turn = form.slope(x, y, z);
      if (turn > 0.62) return '#2f7f72';
      return turn > 0 ? '#5fb5a0' : '#e8eff5';
    },
    { line: 1.8 },
  );
  for (const [y, long, tilt] of [
    [0.008, 0.3, 0.03],
    [-0.016, 0.33, -0.06],
  ])
    model.add(rod(0.003, 0.014, long, 5), y > 0 ? '#2f7f72' : '#c3cad8', {
      at: [0, y, -0.36 - long / 2],
      turn: [-Math.PI / 2 + tilt, 0, 0],
      line: 1.4,
    });
  for (const side of [1, -1])
    model
      .add(
        fin(
          [
            [0, 0],
            [0.05, side * 0.09],
            [0.1, side * 0.045],
            [0.2, side * 0.02],
            [0.2, 0],
          ],
          0.012,
        ),
        '#3f9b8a',
        { at: [0, side * 0.045, 0.34], line: 1.4 },
      )
      .add(
        fin(
          [
            [0, 0],
            [0, side * 0.02],
            [0.17, side * 0.13],
            [0.1, 0],
          ],
          0.014,
        ),
        '#3f9b8a',
        { at: [0, 0, 0.64], line: 1.4 },
      );
  eyes(model, form, -0.3, 0.2, 0.02, { white: 0.45 });
};

const motion = (weights, frame) => {
  let time = 0;
  frame.angle = s =>
    (0.35 * weights.svoem + 0.6 * weights.spring + 0.3 * weights.dyk) *
    (0.25 + smoothstep(-0.4, 0.7, s)) *
    Math.sin(time * 9 - s * 6);
  return t => {
    time = t;
    frame.pitch = 0.35 * weights.spring - 0.7 * weights.dyk;
    frame.roll = 0.25 * weights.spring * Math.sin(t * 6);
  };
};

export const hornfisk = () =>
  createSwimmer({
    length: 1.5,
    poses: ['svoem', 'spring', 'dyk'],
    from: -0.7,
    to: 0.82,
    up: 'x',
    build,
    motion,
    anchors: { svoem: [0, 0, 0], spring: [0, 0, 0], dyk: [0, -0.05, 0] },
  });
