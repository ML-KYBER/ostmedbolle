import { smallBun } from './bun.js';
import { CHEESE, CREAM, INK, ORANGE, PINK, SKY, WOOD } from './paint.js';
import { box, curve, dot, drawn, line, num, ring, shape, soft, sparkle } from './shapes.js';

export const chart = top =>
  [60, 84, 108, 132, 156]
    .map((x, i) => {
      const hgt = 28 + i * 18;
      const y = top + 276 - hgt;
      return shape(
        `M${x},${num(y)}L${x + 18},${num(y)}L${x + 18},${num(top + 276)}L${x},${num(top + 276)}Z`,
        i % 2 ? CHEESE : ORANGE,
        2.6,
      );
    })
    .join('') + line(`M50,${num(top + 276)}L190,${num(top + 276)}`, 3);

export const ticker = top =>
  line(
    `M44,${num(top + 212)}L206,${num(top + 212)}M44,${num(top + 250)}L206,${num(top + 250)}`,
    1.8,
    INK,
    { opacity: '.25' },
  ) +
  line(
    curve(
      [
        [46, top + 262],
        [76, top + 250],
        [104, top + 264],
        [138, top + 214],
        [168, top + 228],
        [200, top + 180],
      ],
      false,
    ),
    8,
  ) +
  line(
    curve(
      [
        [46, top + 262],
        [76, top + 250],
        [104, top + 264],
        [138, top + 214],
        [168, top + 228],
        [200, top + 180],
      ],
      false,
    ),
    4,
    ORANGE,
  ) +
  shape(`M196,${num(top + 192)}L206,${num(top + 170)}L184,${num(top + 176)}Z`, ORANGE, 2.4);

export const shelves = (random, top) =>
  line(
    `M44,${num(top + 214)}L206,${num(top + 214)}M44,${num(top + 268)}L206,${num(top + 268)}`,
    4,
    WOOD,
  ) +
  [68, 118, 168].map(x => smallBun(random, x, top + 212, 40)).join('') +
  [68, 118, 168].map(x => smallBun(random, x, top + 266, 40)).join('') +
  soft(
    `M44,${num(top + 230)}L206,${num(top + 230)}L206,${num(top + 262)}L44,${num(top + 262)}Z`,
    '#FFD36A',
    {
      opacity: '.35',
    },
  );

export const tags = (random, top) =>
  [
    [78, 150, PINK],
    [126, 162, CHEESE],
    [176, 148, SKY],
  ]
    .map(
      ([x, len, c]) =>
        line(`M${x},${num(top + 120)}L${x},${num(top + len)}`, 2, INK, { opacity: '.6' }) +
        shape(
          drawn(
            [
              [x - 16, top + len],
              [x + 16, top + len],
              [x + 16, top + len + 40],
              [x - 16, top + len + 40],
            ],
            random,
            8,
            1,
          ),
          c,
          2.6,
        ) +
        dot(x, top + len + 8, 3, CREAM) +
        line(
          `M${x - 8},${num(top + len + 22)}L${x + 8},${num(top + len + 22)}M${x - 8},${num(top + len + 30)}L${x + 4},${num(top + len + 30)}`,
          2,
          INK,
          { opacity: '.5' },
        ),
    )
    .join('') +
  shape(box(52, top + 254, 198, top + 282, random, 10, 1.2), WOOD, 2.6) +
  line(
    `M70,${num(top + 254)}L70,${num(top + 282)}M125,${num(top + 254)}L125,${num(top + 282)}M180,${num(top + 254)}L180,${num(top + 282)}`,
    2,
    INK,
    { opacity: '.5' },
  );

export const planet = (random, top) =>
  ring(125, top + 212, 30, '#F0AE55', 3.2) +
  `<ellipse cx="125" cy="${num(top + 214)}" rx="46" ry="11" fill="none" stroke="${INK}" stroke-width="3.2" transform="rotate(-16 125 ${num(top + 214)})"/>` +
  `<ellipse cx="125" cy="${num(top + 214)}" rx="46" ry="11" fill="none" stroke="${CHEESE}" stroke-width="1.6" transform="rotate(-16 125 ${num(top + 214)})"/>` +
  sparkle(68, top + 164, 7) +
  sparkle(186, top + 176, 6) +
  sparkle(180, top + 252, 5) +
  dot(58, top + 232, 2.6, CREAM) +
  dot(94, top + 150, 2.2, CREAM);

export const scoreboard = (random, top) =>
  shape(box(56, top + 136, 194, top + 190, random, 10, 1.2), INK, 3) +
  shape(box(68, top + 148, 112, top + 178, random, 8, 0.8), CREAM, 2.2) +
  shape(box(138, top + 148, 182, top + 178, random, 8, 0.8), CREAM, 2.2) +
  line(
    `M80,${num(top + 163)}L100,${num(top + 163)}M150,${num(top + 163)}L170,${num(top + 163)}`,
    4,
    ORANGE,
  ) +
  line(`M125,${num(top + 152)}L125,${num(top + 174)}`, 3, CREAM, { opacity: '.7' }) +
  line(`M125,${num(top + 190)}L125,${num(top + 212)}`, 3) +
  shape(
    drawn(
      [
        [114, top + 212],
        [136, top + 212],
        [132, top + 236],
        [118, top + 236],
      ],
      random,
      8,
      1,
    ),
    ORANGE,
    2.6,
  ) +
  ring(125, top + 252, 20, CHEESE, 3) +
  sparkle(125, top + 252, 9, CREAM, 2);
