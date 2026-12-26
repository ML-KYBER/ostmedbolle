import { RED } from './castle-kit.js';
import { CHEESE, CREAM, INK, ORANGE, SLATE } from './paint.js';
import { box, dot, drawn, line, num, ring, seeded, shape, snowCap, soft } from './shapes.js';

export const barrierParts = () => {
  const r = seeded(163);
  const diag = (x1, y1, x2, y2, n, a, b) =>
    Array.from({ length: n }, (_, i) => {
      const w = (x2 - x1) / n;
      const sx = x1 + i * w;
      return soft(
        `M${num(sx)},${num(y1)}L${num(sx + w)},${num(y1)}L${num(sx + w + 8)},${num(y2)}L${num(sx + 8)},${num(y2)}Z`,
        i % 2 ? b : a,
      );
    }).join('');
  const bands = (x1, y1, x2, y2, n, a, b) =>
    Array.from({ length: n }, (_, i) => {
      const h = (y2 - y1) / n;
      return soft(
        `M${x1},${num(y1 + i * h)}L${x2},${num(y1 + i * h)}L${x2},${num(y1 + (i + 1) * h)}L${x1},${num(y1 + (i + 1) * h)}Z`,
        i % 2 ? b : a,
      );
    }).join('');
  const armShape = drawn(
    [
      [26, 36],
      [230, 36],
      [230, 62],
      [26, 62],
    ],
    r,
    24,
    1.2,
  );
  const toneArm =
    shape(armShape, CREAM, 3.6) +
    diag(34, 37, 226, 61, 9, ORANGE, CREAM) +
    shape(armShape, 'none', 3.6) +
    ring(226, 49, 6, RED, 2.6) +
    snowCap(
      [
        [30, 31],
        [226, 31],
        [226, 39],
        [30, 39],
      ],
      r,
    ) +
    ring(26, 49, 7, SLATE, 3) +
    dot(26, 49, 2.4, CREAM);
  const postShape = drawn(
    [
      [8, 16],
      [42, 16],
      [42, 154],
      [8, 154],
    ],
    r,
    28,
    1.2,
  );
  const post =
    shape(
      drawn(
        [
          [206, 62],
          [234, 62],
          [234, 154],
          [206, 154],
        ],
        r,
        24,
        1,
      ),
      CREAM,
      3.4,
    ) +
    shape(box(210, 62, 230, 70, r, 12, 0.6), ORANGE, 2.6) +
    snowCap(
      [
        [208, 56],
        [232, 56],
        [232, 64],
        [208, 64],
      ],
      r,
    ) +
    shape(postShape, CREAM, 3.6) +
    bands(9, 20, 41, 146, 8, ORANGE, CREAM) +
    shape(postShape, 'none', 3.6) +
    shape(box(2, 148, 48, 160, r, 20, 1), SLATE, 3) +
    shape(box(202, 148, 238, 160, r, 20, 1), SLATE, 3) +
    ring(25, 10, 9, CHEESE, 3);
  return { post, arm: toneArm };
};

export const cheeseSlice = () => {
  const r = seeded(167);
  return (
    shape(
      drawn(
        [
          [4, 40],
          [44, 40],
          [44, 10],
        ],
        r,
        12,
        0.8,
      ),
      CHEESE,
      3.2,
    ) +
    shape(
      drawn(
        [
          [4, 40],
          [44, 40],
          [44, 33],
          [4, 33],
        ],
        r,
        12,
        0.6,
      ),
      '#E89A1E',
      2.6,
    ) +
    `<ellipse cx="32" cy="29" rx="4.4" ry="3.6" fill="#E89A1E" stroke="${INK}" stroke-width="1.8"/>` +
    `<ellipse cx="22" cy="31" rx="3" ry="2.4" fill="#E89A1E" stroke="${INK}" stroke-width="1.6"/>` +
    `<ellipse cx="38" cy="19" rx="2.6" ry="2.2" fill="#E89A1E" stroke="${INK}" stroke-width="1.6"/>` +
    line('M36,16L12,36', 2.6, '#FFFFFF', { opacity: '.55' })
  );
};
