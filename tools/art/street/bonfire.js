import { RED } from './castle-kit.js';
import { CHEESE, INK, LEAF, ORANGE, PLUM, WOOD } from './paint.js';
import { dot, drawn, line, ring, seeded, shape } from './shapes.js';

export const bonfire = () => {
  const r = seeded(241);
  const log = (x1, y1, x2, y2) =>
    line(`M${x1},${y1}L${x2},${y2}`, 12, INK) +
    line(`M${x1},${y1}L${x2},${y2}`, 7.4, WOOD) +
    line(`M${x1},${y1 - 1}L${x2},${y2 - 1}`, 1.6, '#C99A6A', { opacity: '.7' });
  return (
    log(24, 140, 120, 84) +
    log(146, 140, 48, 84) +
    log(36, 128, 134, 128) +
    log(52, 112, 112, 112) +
    log(60, 98, 108, 62) +
    log(106, 98, 62, 62) +
    shape(
      drawn(
        [
          [66, 66],
          [102, 66],
          [98, 38],
          [70, 38],
        ],
        r,
        10,
        0.8,
      ),
      '#2B2342',
      2.8,
    ) +
    line('M70,62L98,62', 2, PLUM, { opacity: '.7' }) +
    ring(84, 30, 8, LEAF, 2.4) +
    line('M80,32Q84,35 88,32', 1.6) +
    dot(81, 29, 1.2, INK) +
    dot(87, 29, 1.2, INK) +
    shape(
      drawn(
        [
          [68, 24],
          [100, 24],
          [96, 20],
          [72, 20],
        ],
        r,
        8,
        0.6,
      ),
      PLUM,
      2.6,
    ) +
    shape(
      drawn(
        [
          [75, 21],
          [93, 21],
          [86, 4],
          [82, -8],
          [80, 4],
        ].map(([x, y]) => [x, y + 8]),
        r,
        8,
        0.6,
      ),
      PLUM,
      2.6,
    ) +
    line('M77,24L91,24', 2.6, CHEESE) +
    line('M96,48L132,28', 4.4, INK) +
    line('M96,48L132,28', 2, WOOD) +
    shape(
      drawn(
        [
          [130, 22],
          [146, 18],
          [142, 30],
          [128, 34],
        ],
        r,
        6,
        0.8,
      ),
      '#E0AA72',
      2.2,
    )
  );
};

export const bonfireFlames = () => {
  const r = seeded(243);
  const flame = (x, w, h, color) =>
    shape(
      drawn(
        [
          [x - w, 134],
          [x - w * 0.8, 134 - h * 0.5],
          [x - w * 0.3, 134 - h * 0.62],
          [x, 134 - h],
          [x + w * 0.3, 134 - h * 0.6],
          [x + w * 0.8, 134 - h * 0.5],
          [x + w, 134],
        ],
        r,
        10,
        1,
      ),
      color,
      2.4,
    );
  return (
    flame(84, 50, 128, RED) +
    flame(58, 26, 84, ORANGE) +
    flame(112, 24, 78, ORANGE) +
    flame(84, 30, 92, CHEESE) +
    flame(84, 14, 52, '#FFF1B8')
  );
};

export const spark = () => dot(5, 5, 3.6, CHEESE) + dot(5, 5, 1.6, '#FFFFFF');
