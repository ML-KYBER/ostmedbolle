import { bun } from './bun.js';
import {
  CHEESE,
  CREAM,
  INK,
  ORANGE,
  curve,
  dot,
  drawn,
  line,
  num,
  oval,
  seeded,
  shape,
  sticker,
  wobble,
} from './paint.js';

export const magnifier = () => {
  const random = seeded(23),
    cx = 84,
    cy = 80,
    k = Math.SQRT1_2,
    axis = (d, o) => [cx + (d - o) * k, cy + (d + o) * k],
    handle = drawn(
      [
        axis(50, -11),
        axis(116, -12),
        axis(124, -7),
        axis(126, 0),
        axis(124, 7),
        axis(116, 12),
        axis(50, 11),
      ],
      random,
      7,
      1,
    ),
    collar = drawn([axis(50, -15), axis(68, -15), axis(68, 15), axis(50, 15)], random, 6, 0.8),
    rim = curve(wobble(oval(cx, cy, 58, 58, 36), random, 1)),
    glass = curve(wobble(oval(cx, cy, 45, 45, 30), random, 0.8)),
    question = curve(
      [
        [146, 40],
        [148, 27],
        [159, 20],
        [171, 25],
        [173, 37],
        [165, 46],
        [159, 52],
        [159, 61],
      ],
      false,
    );
  return [
    sticker(handle, '#A86B3C'),
    line(`M${axis(80, -5).map(num)}L${axis(110, -6).map(num)}`, 2.4, '#D9A066'),
    sticker(collar, CHEESE),
    sticker(rim, ORANGE),
    `<clipPath id="glas"><path d="${glass}"/></clipPath>`,
    shape(glass, '#EAF6FB', 3),
    `<g clip-path="url(#glas)">${bun(random, cx + 4, cy + 56, 94, 'look')}</g>`,
    line(glass, 3),
    line(
      curve(
        [
          [cx - 35, cy - 2],
          [cx - 31, cy - 20],
          [cx - 19, cy - 32],
        ],
        false,
      ),
      5,
      '#FFFFFF',
      { opacity: '.9' },
    ),
    dot(cx - 36, cy + 10, 2.6, '#FFFFFF', { opacity: '.9' }),
    line(question, 14),
    line(question, 7, CREAM),
    dot(159, 76, 7, INK),
    dot(159, 76, 3.4, CREAM),
  ].join('');
};
