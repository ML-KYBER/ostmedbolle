import { bun } from './bun.js';
import { poly } from './castle-kit.js';
import { INTRO, inked, numerals, numeralsWidth } from './intro-kit.js';
import { CHEESE, CREAM, INK, ORANGE, PAPER, PINK, WOOD } from './paint.js';
import {
  box,
  curve,
  dot,
  drawn,
  line,
  oval,
  plate,
  pt,
  ring,
  seeded,
  shape,
  soft,
  sparkle,
  wobble,
} from './shapes.js';

export const galaksenStreak = () =>
  soft(
    poly([
      [12, 4],
      [15, 190],
      [12, 230],
      [9, 190],
    ]),
    CREAM,
    { opacity: '.35' },
  ) +
  soft(
    poly([
      [12, 90],
      [14, 200],
      [12, 230],
      [10, 200],
    ]),
    CREAM,
    { opacity: '.6' },
  ) +
  sparkle(12, 220, 10, CREAM, 2);

export const galaksenRing = () =>
  `<g transform="rotate(-12 70 40)">${inked(curve(oval(70, 40, 60, 22, 28)), 4, CREAM)}</g>` +
  ring(124, 36, 7, PINK, 2.6);

export const galaksenMotif = () => {
  const r = seeded(631),
    band = (from, to) =>
      curve(
        Array.from({ length: 17 }, (_, i) => {
          const t = from + ((to - from) * i) / 16;
          return [120 + 108 * Math.cos(t), 128 + 30 * Math.sin(t)];
        }),
        false,
      );
  return (
    `<g transform="rotate(-16 120 128)">${inked(band(Math.PI, 2 * Math.PI), 12, PAPER)}</g>` +
    plate(curve(wobble(oval(120, 120, 66, 66, 30), r, 1.6)), PINK, r, 4) +
    soft(curve(wobble(oval(104, 92, 14, 9, 16), r, 0.8)), '#F07FB2') +
    soft(curve(wobble(oval(146, 148, 10, 7, 16), r, 0.8)), '#F07FB2') +
    soft(curve(wobble(oval(88, 150, 7, 5, 14), r, 0.6)), '#F07FB2') +
    line('M76,104Q84,72 112,62', 6, CREAM, { opacity: '.7' }) +
    `<g transform="rotate(-16 120 128)">${inked(band(0, Math.PI), 12, PAPER)}</g>` +
    sparkle(38, 46, 15, CHEESE, 2.8) +
    sparkle(204, 40, 10, CREAM, 2.4) +
    sparkle(206, 206, 12, CHEESE, 2.6) +
    sparkle(30, 196, 8, CREAM, 2.2)
  );
};

const indeksPoints = [
  [10, 180],
  [80, 150],
  [130, 165],
  [200, 110],
  [250, 125],
  [320, 70],
  [370, 85],
  [470, 20],
];

export const indeksLine = () =>
  inked(`M${indeksPoints.map(pt).join('L')}`, 7, ORANGE) +
  indeksPoints
    .slice(1, -1)
    .map(([x, y]) => ring(x, y, 6, CREAM, 2.6))
    .join('');

export const indeksTag = () => {
  const r = seeded(653);
  return (
    plate(box(6, 8, 102, 46, r, 18, 1), PAPER, r) +
    ring(16, 27, 3.4, CREAM, 2) +
    numerals('+3,1', 60 - numeralsWidth('+3,1', 20) / 2, 17, 20, INTRO.green, 3.4)
  );
};

export const indeksMotif = () => {
  const r = seeded(659),
    points = [
      [44, 186],
      [84, 152],
      [112, 166],
      [150, 114],
      [176, 126],
      [200, 76],
    ];
  return (
    line('M36,24L36,206L218,206', 5) +
    [70, 108, 146, 184].map(x => line(`M${x},206L${x},214`, 3.4)).join('') +
    inked(`M${points.map(pt).join('L')}`, 10, ORANGE) +
    points
      .slice(1, -1)
      .map(([x, y]) => ring(x, y, 7, CREAM, 3))
      .join('') +
    bun(r, 198, 80, 64, 'grin')
  );
};

export const receipt = () => {
  const r = seeded(661),
    zig = (y, dir) => Array.from({ length: 8 }, (_, i) => [8 + i * 8, y + (i % 2 ? dir * 5 : 0)]),
    outline = [...zig(8, 1), [64, 8], [64, 104], ...zig(104, -1).reverse()];
  return (
    shape(curve(wobble(outline, r, 0.6)), CREAM, 2.8) +
    [
      [16, 26, 52],
      [16, 36, 44],
      [16, 46, 56],
      [16, 56, 40],
    ]
      .map(([x1, y, x2]) => line(`M${x1},${y}L${x2},${y}`, 3, INK, { opacity: '.4' }))
      .join('') +
    line('M14,66L58,66', 2, INK, { opacity: '.5', 'stroke-dasharray': '3 4' }) +
    numerals('42,50', 58 - numeralsWidth('42,50', 13), 74, 13, INK, 2.8)
  );
};

export const kroneCoin = () => {
  const r = seeded(667);
  return (
    shape(
      curve(wobble(oval(40, 40, 34, 34, 30), r, 1)) + curve(oval(40, 40, 9, 9, 16)),
      INTRO.silver,
      3,
      { 'fill-rule': 'evenodd' },
    ) +
    Array.from({ length: 12 }, (_, i) => {
      const a = (Math.PI * i) / 6;
      return dot(40 + 25 * Math.cos(a), 40 + 25 * Math.sin(a), 2, INTRO.silverDark);
    }).join('') +
    line('M16,30Q22,14 40,10', 4, CREAM, { opacity: '.7' })
  );
};

export const tenCoin = () => {
  const r = seeded(673);
  return (
    shape(curve(wobble(oval(40, 40, 34, 34, 30), r, 1)), INTRO.gold, 3) +
    line(curve(oval(40, 40, 26, 26, 24)), 2, INTRO.goldDark, { opacity: '.6' }) +
    numerals('10', 40 - numeralsWidth('10', 24) / 2, 28, 24, INTRO.goldDark, 4) +
    line('M16,30Q22,14 40,10', 4, CREAM, { opacity: '.7' })
  );
};

export const regnskabMotif = () => {
  const r = seeded(677),
    scalePan = x =>
      line(`M${x},74L${x - 22},130M${x},74L${x + 22},130`, 3, INTRO.gold) +
      shape(
        drawn(
          [
            [x - 28, 130],
            [x + 28, 130],
            [x + 18, 150],
            [x - 18, 150],
          ],
          r,
          12,
          1,
        ),
        INTRO.gold,
        3.4,
      );
  return (
    shape(
      drawn(
        [
          [86, 214],
          [154, 214],
          [142, 196],
          [98, 196],
        ],
        r,
        14,
        1,
      ),
      WOOD,
      3.4,
    ) +
    inked('M120,198L120,64', 7, INTRO.gold) +
    inked('M38,74L202,74', 8, INTRO.gold) +
    line('M48,71L110,71', 3, CREAM, { opacity: '.6' }) +
    ring(120, 56, 10, INTRO.gold, 3.4) +
    scalePan(44) +
    scalePan(196) +
    [124, 117, 110]
      .map(
        y =>
          `<ellipse cx="44" cy="${y}" rx="17" ry="5.5" fill="${CHEESE}" stroke="${INK}" stroke-width="2.4"/>`,
      )
      .join('') +
    bun(r, 196, 128, 44, 'smile')
  );
};
