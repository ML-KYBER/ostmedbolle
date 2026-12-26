import { inked } from './intro-kit.js';
import { CHEESE, CREAM, INK } from './paint.js';
import {
  box,
  curve,
  dot,
  drawn,
  line,
  num,
  oval,
  ring,
  seeded,
  shape,
  sparkle,
  wobble,
} from './shapes.js';

const badgeDome = (cx, base, rx, ry, r) =>
  curve(
    wobble(
      [
        ...Array.from({ length: 13 }, (_, i) => {
          const t = Math.PI + (Math.PI * i) / 12;
          return [cx + rx * Math.cos(t), base + ry * Math.sin(t)];
        }),
        [cx + rx * 0.8, base + 4],
        [cx - rx * 0.8, base + 4],
      ],
      r,
      0.8,
    ),
  );

export const ovalShape = (cx, cy, rx, ry, r, amount = 0.8) =>
  curve(wobble(oval(cx, cy, rx, ry, 24), r, amount));

const seedDot = (x, y, a, color) =>
  `<ellipse cx="${x}" cy="${y}" rx="2.4" ry="1.3" transform="rotate(${a} ${x} ${y})" fill="${color}"/>`;

export const SIGN_ART = {
  rundstykket: r =>
    shape(ovalShape(50, 54, 28, 18, r), '#E3A35C', 2.8) +
    line('M28,50Q50,40 72,50', 3, '#A8682F') +
    [
      [38, 60],
      [46, 64],
      [56, 61],
      [64, 57],
      [42, 47],
      [58, 45],
    ]
      .map(([x, y]) => dot(x, y, 1.3, INK))
      .join(''),
  kaiserbollen: r =>
    shape(ovalShape(50, 52, 26, 24, r), '#D9944F', 2.8) +
    Array.from({ length: 5 }, (_, k) => {
      const a = (2 * Math.PI * k) / 5 - Math.PI / 2;
      const b = a + 0.6;
      return line(
        `M50,52Q${num(50 + 14 * Math.cos(b))},${num(52 + 14 * Math.sin(b))} ${num(50 + 21 * Math.cos(a))},${num(52 + 21 * Math.sin(a))}`,
        2.6,
        '#8F5426',
      );
    }).join(''),
  briochen: r =>
    shape(ovalShape(50, 60, 26, 17, r), '#E6A25C', 2.8) +
    shape(ovalShape(50, 38, 12, 11, r), '#E6A25C', 2.8) +
    line('M36,54Q42,48 50,48', 2.6, CREAM, { opacity: '.6' }),
  smoerbollen: r =>
    shape(badgeDome(50, 66, 28, 30, r), '#E08A3C', 2.8) +
    shape(box(40, 34, 60, 46, r, 10, 0.6), '#FFE27A', 2.4),
  havartien: r =>
    shape(
      drawn(
        [
          [20, 68],
          [80, 68],
          [80, 34],
        ],
        r,
        12,
        0.8,
      ),
      '#FFE08A',
      2.8,
    ) +
    dot(62, 58, 4, '#E8B94A') +
    dot(72, 48, 3, '#E8B94A') +
    dot(48, 62, 2.6, '#E8B94A'),
  vesterhavsosten: r =>
    shape(
      drawn(
        [
          [20, 66],
          [80, 66],
          [80, 32],
        ],
        r,
        12,
        0.8,
      ),
      '#F2B440',
      2.8,
    ) +
    shape(box(20, 66, 80, 73, r, 12, 0.6), '#C97A1C', 2.4) +
    [
      [60, 56],
      [70, 46],
      [50, 60],
      [74, 58],
    ]
      .map(([x, y]) => sparkle(x, y, 3, CREAM, 1))
      .join(''),
  kardemommebollen: () =>
    inked('M50,52Q50,42 60,44Q70,48 66,60Q60,72 46,70Q30,66 32,50Q36,32 56,32', 8, '#C98A4A') +
    [
      [44, 40],
      [62, 54],
      [40, 62],
      [56, 66],
    ]
      .map(([x, y]) => dot(x, y, 1.6, CREAM))
      .join(''),
  hveden: r =>
    line('M50,82L50,22', 3, '#B47A3E') +
    [30, 42, 54, 66]
      .map(
        y =>
          shape(ovalShape(43, y, 6, 3.4, r, 0.3), CHEESE, 1.6, {
            transform: `rotate(35 43 ${y})`,
          }) +
          shape(ovalShape(57, y, 6, 3.4, r, 0.3), CHEESE, 1.6, {
            transform: `rotate(-35 57 ${y})`,
          }),
      )
      .join('') +
    shape(ovalShape(50, 20, 3.4, 6, r, 0.3), CHEESE, 1.6),
  skolebollen: r =>
    shape(badgeDome(50, 68, 28, 32, r), '#E6A25C', 2.8) +
    shape(badgeDome(50, 54, 25, 18, r), '#6B3E26', 2.4) +
    ring(50, 44, 6, '#FFE08A', 2) +
    [
      [34, 48],
      [40, 40],
      [62, 40],
      [66, 50],
      [56, 52],
      [44, 52],
    ]
      .map(([x, y]) => dot(x, y, 1.5, CREAM))
      .join(''),
  fiberbollen: r =>
    shape(badgeDome(50, 66, 28, 30, r), '#A9744A', 2.8) +
    [
      [36, 52, 20, CREAM],
      [46, 44, -30, '#4A3022'],
      [56, 52, 40, CREAM],
      [64, 46, -10, '#4A3022'],
      [42, 58, 70, '#4A3022'],
      [52, 38, 10, CREAM],
      [60, 60, -40, CREAM],
      [30, 60, 30, '#4A3022'],
    ]
      .map(([x, y, a, c]) => seedDot(x, y, a, c))
      .join(''),
  tebirkesen: r =>
    shape(box(24, 38, 76, 66, r, 12, 1), '#E8B070', 2.8) +
    line('M28,52L72,52', 2, '#B47A3E', { opacity: '.6' }) +
    [32, 40, 48, 56, 64].map(x => dot(x, 44, 1.3, INK) + dot(x + 4, 59, 1.3, INK)).join(''),
  cheddarbollen: r =>
    shape(badgeDome(50, 68, 28, 32, r), '#E08A3C', 2.8) +
    shape(
      curve(
        wobble(
          [
            [24, 50],
            [36, 42],
            [50, 39],
            [64, 42],
            [76, 50],
            [72, 58],
            [66, 52],
            [60, 62],
            [54, 54],
            [46, 60],
            [40, 53],
            [30, 58],
          ],
          r,
          0.6,
        ),
      ),
      '#E8952A',
      2.4,
    ),
};

const SIGN_GROUNDS = ['#FFB43F', '#F9D7B5', '#FFE9A8', '#F4B9A0', '#E8D3A8', '#FFC9A3'];

export const signBadge = (id, i) => {
  const r = seeded(733 + i * 6);
  return (
    ring(50, 50, 43, SIGN_GROUNDS[i % SIGN_GROUNDS.length], 3.4) +
    line(curve(oval(50, 50, 37, 37, 24)), 2, CREAM, { opacity: '.7' }) +
    SIGN_ART[id](r)
  );
};
