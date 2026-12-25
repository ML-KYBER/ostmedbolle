import {
  CHEESE,
  CREAM,
  INK,
  PINK,
  SKY,
  curve,
  drawn,
  line,
  oval,
  seeded,
  shape,
  sparkle,
  sticker,
  wobble,
} from './paint.js';

export const rosette = () => {
  const random = seeded(11),
    cx = 100,
    cy = 82,
    tail = side =>
      drawn(
        [
          [cx + 26 * side, cy + 28],
          [cx + 4 * side, cy + 40],
          [cx + 20 * side, cy + 106],
          [cx + 31 * side, cy + 94],
          [cx + 45 * side, cy + 100],
        ],
        random,
        7,
        1.2,
      ),
    edge = curve(
      wobble(
        Array.from({ length: 84 }, (_, i) => {
          const t = (2 * Math.PI * i) / 84,
            r = 52 + 9 * Math.sin(Math.PI * ((i % 6) / 6)) ** 0.6;
          return [cx + r * Math.cos(t), cy + r * Math.sin(t)];
        }),
        random,
        0.8,
      ),
    ),
    inner = curve(wobble(oval(cx, cy, 41, 41, 30), random, 1.2)),
    one = curve(
      wobble(
        [
          [cx - 25, cy - 10],
          [cx - 16, cy - 21],
          [cx - 14, cy + 21],
        ],
        random,
        0.8,
      ),
      false,
    ),
    zero = curve(wobble(oval(cx + 11, cy, 12.5, 20.5, 16), random, 1.2));
  return [
    sticker(tail(-1), SKY),
    sticker(tail(1), PINK),
    sticker(edge, CREAM),
    shape(inner, CHEESE, 3),
    `<circle cx="${cx}" cy="${cy}" r="48" fill="none" stroke="${INK}" stroke-width="2" stroke-dasharray="3.5 5" stroke-linecap="round" opacity=".45"/>`,
    line(one, 9),
    line(zero, 9),
    sparkle(34, 38, 12),
    sparkle(167, 40, 9),
    sparkle(166, 128, 8),
  ].join('');
};
