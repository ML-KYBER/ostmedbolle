import { bun } from './bun.js';
import { INTRO, inked, numerals, numeralsWidth } from './intro-kit.js';
import { CHEESE, CREAM, INK, LEAF, LILAC, ORANGE, PINK, SKY, WOOD } from './paint.js';
import { box, drawn, line, plate, ring, seeded, shape, soft, sparkle } from './shapes.js';
import { blob } from './townsfolk.js';

export const introPennant = (color, seed) => {
  const r = seeded(seed);
  return (
    inked('M12,10L12,90', 3, WOOD) +
    shape(
      drawn(
        [
          [13, 12],
          [56, 28],
          [13, 44],
        ],
        r,
        12,
        1,
      ),
      color,
      3,
    ) +
    line('M18,28L38,28', 3, CREAM, { opacity: '.7' }) +
    ring(12, 8, 4, CHEESE, 2.2)
  );
};

export const confetti = () =>
  [
    [18, 20, 10, 6, 20, CHEESE],
    [62, 14, 8, 8, -30, SKY],
    [84, 38, 10, 5, 50, PINK],
    [34, 50, 9, 6, -15, LEAF],
    [70, 70, 10, 6, 35, CREAM],
    [16, 78, 8, 8, 10, SKY],
    [46, 86, 10, 5, -40, CHEESE],
    [88, 86, 7, 7, 25, PINK],
  ]
    .map(
      ([x, y, w, h, a, color]) =>
        `<rect x="${x - w / 2}" y="${y - h / 2}" width="${w}" height="${h}" rx="1.5" fill="${color}" stroke="${INK}" stroke-width="1.8" transform="rotate(${a} ${x} ${y})"/>`,
    )
    .join('') +
  line('M44,24Q50,18 54,26T64,28', 3, ORANGE) +
  line('M54,52Q60,46 64,54T74,56', 3, LILAC);

const podiumBlock = (x1, y1, x2, y2, n, size, r) =>
  plate(box(x1, y1, x2, y2, r, 18, 1), CREAM, r) +
  line(`M${x1 + 6},${y1 + 10}L${x2 - 6},${y1 + 10}`, 2.4, INK, { opacity: '.2' }) +
  numerals(n, (x1 + x2) / 2 - numeralsWidth(n, size) / 2, y1 + 18, size, INK, size / 6);

export const podiumParticle = () => {
  const r = seeded(691);
  return podiumBlock(14, 34, 86, 92, '1', 30, r) + sparkle(50, 18, 11, CHEESE, 2.4);
};

export const bydelMotif = () => {
  const r = seeded(701),
    flag = (x, top, color) =>
      inked(`M${x},${top + 52}L${x},${top}`, 3.4, WOOD) +
      shape(
        drawn(
          [
            [x + 1, top + 2],
            [x + 46, top + 18],
            [x + 1, top + 34],
          ],
          r,
          12,
          1,
        ),
        color,
        3.4,
      ) +
      ring(x, top - 3, 4.5, CHEESE, 2.4);
  return (
    flag(40, 74, SKY) +
    flag(168, 96, PINK) +
    flag(104, 36, CHEESE) +
    podiumBlock(22, 128, 92, 212, '2', 30, r) +
    podiumBlock(148, 150, 218, 212, '3', 28, r) +
    podiumBlock(86, 90, 154, 212, '1', 36, r)
  );
};

export const flourPuff = () => {
  const r = seeded(709);
  return (
    shape(blob(50, 42, 38, 26, 5, r, 1.6), CREAM, 2.6) +
    soft(blob(40, 36, 16, 8, 3, r, 0.8), '#FFFFFF', { opacity: '.7' }) +
    [
      [10, 18, 3],
      [90, 20, 2.6],
      [16, 72, 2.4],
      [86, 70, 3],
      [52, 76, 2],
    ]
      .map(([x, y, rad]) => ring(x, y, rad, CREAM, 1.6))
      .join('')
  );
};

export const rollingPin = () => {
  const r = seeded(719);
  return (
    shape(box(6, 20, 36, 32, r, 10, 0.6), WOOD, 2.8) +
    shape(box(134, 20, 164, 32, r, 10, 0.6), WOOD, 2.8) +
    plate(
      drawn(
        [
          [38, 10],
          [132, 10],
          [138, 26],
          [132, 42],
          [38, 42],
          [32, 26],
        ],
        r,
        16,
        1,
      ),
      '#E2B07A',
      r,
      3,
    ) +
    line('M48,18L120,18', 3, CREAM, { opacity: '.6' }) +
    line('M60,32Q80,30 100,33', 2, WOOD, { opacity: '.5' })
  );
};

export const bagMotif = () => {
  const r = seeded(727);
  return (
    [
      'M90,58Q78,46 90,36Q102,26 90,14',
      'M120,52Q108,40 120,30Q132,20 120,8',
      'M150,58Q138,46 150,36Q162,26 150,14',
    ]
      .map(d => inked(d, 6, CREAM))
      .join('') +
    plate(
      drawn(
        [
          [22, 170],
          [218, 170],
          [206, 198],
          [34, 198],
        ],
        r,
        16,
        1,
      ),
      INTRO.tray,
      r,
      4,
    ) +
    line('M38,180L202,180', 2.6, CREAM, { opacity: '.35' }) +
    bun(r, 120, 174, 150, 'smile')
  );
};
