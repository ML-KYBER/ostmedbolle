import { poly } from './castle-kit.js';
import { CHEESE, CREAM, CRUST, INK, LEAF, ORANGE, PINK, SKY, TILE, WOOD } from './paint.js';
import { KAL_A } from './party.js';
import { curve, dot, drawn, line, oval, ring, seeded, shape, wobble } from './shapes.js';

export const lentenBun = () => {
  const r = seeded(227);
  return (
    line('M20,2Q14,6 20,9Q26,6 20,2', 1.8) +
    shape(
      drawn(
        [
          [4, 30],
          [36, 30],
          [38, 20],
          [2, 20],
        ],
        r,
        8,
        0.8,
      ),
      CRUST,
      2.6,
    ) +
    shape(
      drawn(
        [
          [3, 20],
          [37, 20],
          [36, 15],
          [4, 15],
        ],
        r,
        8,
        0.6,
      ),
      CREAM,
      2.2,
    ) +
    shape(curve(wobble(oval(20, 12, 18, 10, 14), r, 1)), '#F0AE55', 2.6) +
    shape(
      drawn(
        [
          [7, 9],
          [18, 4],
          [32, 8],
          [34, 12],
          [26, 14],
          [18, 11],
          [10, 15],
          [6, 13],
        ],
        r,
        6,
        0.6,
      ),
      PINK,
      1.8,
    ) +
    dot(15, 8, 1.3, CREAM) +
    dot(24, 9, 1.3, SKY) +
    dot(29, 11, 1.3, CHEESE) +
    dot(11, 12, 1.3, CHEESE)
  );
};

export const lentenTwigs = () => {
  const r = seeded(229);
  const twigs = [-20, -10, 0, 10, 20]
    .map(k => `M35,122Q${35 + k * 0.7},${80} ${35 + k * 1.6},${30 + Math.abs(k) * 0.5}`)
    .join('');
  const feathers = [
    [14, 48, PINK],
    [56, 42, CHEESE],
    [24, 28, SKY],
    [48, 24, ORANGE],
    [36, 20, PINK],
  ]
    .map(([x, y, c]) =>
      shape(
        drawn(
          [
            [x, y],
            [x - 5, y - 7],
            [x, y - 20],
            [x + 5, y - 7],
          ],
          r,
          6,
          0.6,
        ),
        c,
        2,
      ),
    )
    .join('');
  return (
    line(twigs, 5, INK) +
    line(twigs, 2.4, WOOD) +
    feathers +
    shape(
      drawn(
        [
          [24, 96],
          [46, 96],
          [44, 112],
          [26, 112],
        ],
        r,
        8,
        0.6,
      ),
      PINK,
      2.4,
    ) +
    shape(
      drawn(
        [
          [18, 118],
          [52, 118],
          [48, 148],
          [22, 148],
        ],
        r,
        10,
        0.8,
      ),
      TILE,
      3,
    ) +
    line('M20,126L50,126', 2, INK, { opacity: '.4' })
  );
};

export const daffodil = (closed = false) => {
  const r = seeded(233);
  const bloom = (x, y, k) =>
    closed
      ? shape(
          drawn(
            [
              [x - 5, y + 8],
              [x - 6, y - 4],
              [x, y - 14],
              [x + 6, y - 4],
              [x + 5, y + 8],
            ],
            r,
            6,
            0.6,
          ),
          '#F0C85A',
          2.2,
        )
      : `<g transform="rotate(${k} ${x} ${y})">` +
        [0, 1, 2, 3, 4, 5]
          .map(i => {
            const t = (Math.PI * 2 * i) / 6;
            return shape(
              curve(oval(x + 6.5 * Math.cos(t), y + 6.5 * Math.sin(t), 4.6, 3.2, 8)),
              '#FFD84A',
              1.6,
            );
          })
          .join('') +
        ring(x, y, 4, ORANGE, 1.8) +
        '</g>';
  return (
    line('M14,60L10,24M25,62L26,18M36,60L42,28', 3.4, INK) +
    line('M14,60L10,24M25,62L26,18M36,60L42,28', 1.6, LEAF) +
    shape(
      poly([
        [16, 60],
        [4, 34],
        [12, 52],
      ]),
      LEAF,
      2,
    ) +
    shape(
      poly([
        [34, 60],
        [46, 38],
        [38, 54],
      ]),
      LEAF,
      2,
    ) +
    bloom(11, 24, -12) +
    bloom(26, 17, 0) +
    bloom(40, 27, 14) +
    shape(
      drawn(
        [
          [10, 62],
          [40, 62],
          [36, 86],
          [14, 86],
        ],
        r,
        8,
        0.8,
      ),
      TILE,
      3,
    ) +
    shape(
      drawn(
        [
          [8, 58],
          [42, 58],
          [42, 66],
          [8, 66],
        ],
        r,
        8,
        0.8,
      ),
      '#E5875A',
      2.8,
    )
  );
};

export const easterEgg = () => {
  const r = seeded(239);
  return (
    shape(curve(wobble(oval(14, 19, 11, 15, 16), r, 0.8)), KAL_A(PINK), 2.6) +
    line('M3.5,16Q14,22 24.5,16M4,24Q14,30 24,24', 2.4, '#FFFFFF', { opacity: '.9' }) +
    dot(10, 12, 1.8, CHEESE) +
    dot(18, 11, 1.8, SKY)
  );
};
