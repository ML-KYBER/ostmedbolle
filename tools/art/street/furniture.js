import { CHEESE, CREAM, INK, LEAF, ORANGE, ORANGE_DARK, PINK, SKY, WOOD } from './paint.js';
import {
  box,
  curve,
  dot,
  drawn,
  line,
  oval,
  ring,
  seeded,
  shape,
  sparkle,
  wobble,
} from './shapes.js';

export const lamp = () => {
  const r = seeded(7);
  return (
    line('M30,250L30,60', 7) +
    shape(box(18, 236, 42, 256, r, 8, 1), INK, 3) +
    shape(
      drawn(
        [
          [10, 24],
          [50, 24],
          [30, 4],
        ],
        r,
        8,
        1,
      ),
      INK,
      3,
    ) +
    shape(
      drawn(
        [
          [14, 62],
          [46, 62],
          [42, 26],
          [18, 26],
        ],
        r,
        8,
        1.2,
      ),
      'var(--lys, #FFF3D6)',
      3.4,
    ) +
    line('M30,26L30,62', 2.4, INK, { opacity: '.35' }) +
    dot(30, 4, 4, INK)
  );
};

export const bike = () => {
  const r = seeded(19);
  const wheel = (x, y) =>
    ring(x, y, 28, 'none', 4) + ring(x, y, 20, 'none', 2, { opacity: '.35' }) + dot(x, y, 4, INK);
  const frame =
    'M40,70L72,32M40,70L80,74M80,74L72,32M72,32L112,30M80,74L112,30M112,30L120,70M112,30L116,20M106,18L126,18';
  const saddle = 'M60,28L82,28';
  return (
    wheel(40, 70) +
    wheel(120, 70) +
    line(frame, 8) +
    line(frame, 3.6, SKY) +
    line(saddle, 7) +
    shape(box(120, 32, 148, 50, r, 8, 1), CREAM, 2.8) +
    line('M124,38L144,38M124,44L144,44', 1.8, INK, { opacity: '.5' })
  );
};

export const bench = () => {
  const r = seeded(29);
  return (
    shape(box(10, 36, 150, 48, r, 10, 1.2), WOOD, 3) +
    shape(box(10, 20, 150, 32, r, 10, 1.2), WOOD, 3) +
    shape(box(14, 54, 150, 66, r, 10, 1.2), WOOD, 3) +
    line('M24,66L20,88M136,66L140,88M24,48L24,54M136,48L136,54', 5) +
    line('M18,34L18,20M142,34L142,20', 4)
  );
};

export const bollard = () => {
  const r = seeded(31);
  return (
    shape(box(8, 10, 22, 68, r, 8, 1), '#6B5A4C', 3) +
    shape(curve(wobble(oval(15, 10, 8, 5, 14), r, 0.6)), '#6B5A4C', 3) +
    line('M8,28L22,28', 3, CREAM, { opacity: '.8' })
  );
};

export const mailbox = () => {
  const r = seeded(43);
  return (
    line('M30,96L30,120', 7) +
    shape(box(8, 20, 52, 96, r, 10, 1.2), ORANGE_DARK, 3.2) +
    `<path d="M8,20A22,16 0 0 1 52,20Z" fill="${ORANGE_DARK}" stroke="${INK}" stroke-width="3.2" stroke-linejoin="round"/>` +
    line('M16,40L44,40', 4) +
    line('M18,58L42,58M18,66L36,66', 2, INK, { opacity: '.45' })
  );
};

export const spruce = () => {
  const r = seeded(47);
  return (
    [
      [60, 50, 30],
      [60, 86, 40],
      [60, 124, 52],
    ]
      .map(([x, y, w]) =>
        shape(
          drawn(
            [
              [x - w, y + 34],
              [x, y - 18],
              [x + w, y + 34],
            ],
            r,
            8,
            1.4,
          ),
          LEAF,
          3,
        ),
      )
      .join('') +
    shape(box(50, 156, 70, 178, r, 6, 0.8), WOOD, 2.6) +
    sparkle(60, 32, 11, CHEESE, 2.6) +
    [
      [46, 82, ORANGE],
      [76, 100, PINK],
      [40, 130, SKY],
      [82, 140, CHEESE],
      [60, 112, ORANGE],
    ]
      .map(([x, y, c]) => dot(x, y, 4.5, c, { stroke: INK, 'stroke-width': '1.8' }))
      .join('')
  );
};
