import { CHEESE, CREAM, LILAC, WOOD } from './paint.js';
import { bulbs, curve, dot, drawn, line, ring, shape, sparkle } from './shapes.js';

export const crystal = (random, top) =>
  [
    [52, 94],
    [198, 156],
  ]
    .map(([x1, x2]) =>
      shape(
        drawn(
          [
            [x1, top + 120],
            [x2, top + 120],
            [x2 + (x1 < x2 ? 10 : -10), top + 200],
            [x2, top + 284],
            [x1, top + 284],
          ],
          random,
          10,
          1.4,
        ),
        LILAC,
        3,
      ),
    )
    .join('') +
  shape(
    drawn(
      [
        [104, top + 284],
        [146, top + 284],
        [140, top + 262],
        [110, top + 262],
      ],
      random,
      8,
      1,
    ),
    WOOD,
    2.6,
  ) +
  ring(125, top + 232, 30, '#D7F0FF', 3.2) +
  line(
    curve(
      [
        [110, top + 214],
        [118, top + 206],
        [128, top + 205],
      ],
      false,
    ),
    3.4,
    '#FFFFFF',
  ) +
  sparkle(142, top + 220, 6, CHEESE, 2);

export const facadeStars = top =>
  sparkle(48, top + 60, 5) +
  sparkle(276, top + 160, 5) +
  dot(30, top + 230, 2.2, CREAM) +
  dot(300, top + 60, 2.2, CREAM) +
  sparkle(24, top + 330, 4);

export const lights = (random, top) =>
  bulbs(
    [
      [20, top + 22],
      [56, top + 34],
      [92, top + 24],
      [128, top + 36],
      [164, top + 24],
      [200, top + 36],
      [236, top + 24],
      [272, top + 36],
      [302, top + 24],
    ],
    ['gul', 'roed', 'blaa', 'lyseroed'],
    random,
  );
