import { poly } from './castle-kit.js';
import { INTRO, numerals } from './intro-kit.js';
import { CHEESE, CREAM, INK, PAPER, WOOD } from './paint.js';
import { box, curve, dot, drawn, line, plate, ring, seeded, shape, wobble } from './shapes.js';

export const tickerChip = () => {
  const r = seeded(613);
  return (
    plate(box(6, 8, 114, 54, r, 20, 1), INTRO.ticker, r) +
    shape(
      poly([
        [14, 38],
        [30, 38],
        [22, 24],
      ]),
      INTRO.green,
      2,
    ) +
    numerals('+2,4%', 38, 23, 16, INTRO.green, 3)
  );
};

export const tickerTape = () => {
  const r = seeded(617);
  const wave = x => 4 * Math.sin(x / 40);
  const xs = Array.from({ length: 25 }, (_, i) => 4 + i * 19.6);
  const top = xs.map(x => [x, 12 + wave(x)]);
  const bottom = xs.map(x => [x, 50 + wave(x)]).reverse();
  const entries = [
    [16, true, '12,40'],
    [134, false, '8,15'],
    [252, true, '3,02'],
    [370, false, '0,85'],
  ];
  return (
    shape(curve(wobble([...top, ...bottom], r, 0.8)), PAPER, 3) +
    xs
      .slice(1, -1)
      .map(
        x =>
          dot(x, 18 + wave(x), 1.6, INK, { opacity: '.25' }) +
          dot(x, 44 + wave(x), 1.6, INK, { opacity: '.25' }),
      )
      .join('') +
    entries
      .map(([x, up, value]) => {
        const y = 31 + wave(x + 10);
        return (
          shape(
            poly(
              up
                ? [
                    [x, y + 6],
                    [x + 14, y + 6],
                    [x + 7, y - 7],
                  ]
                : [
                    [x, y - 6],
                    [x + 14, y - 6],
                    [x + 7, y + 7],
                  ],
            ),
            up ? INTRO.green : INTRO.red,
            2,
          ) + numerals(value, x + 22, y - 8, 16, INK, 3)
        );
      })
      .join('')
  );
};

export const boersenMotif = () => {
  const r = seeded(619);
  const xs = Array.from({ length: 12 }, (_, i) => 14 + i * 19.3);
  const edge = x => 184 + 10 * Math.sin((x - 14) / 34);
  const tape = [...xs.map(x => [x, edge(x)]), ...xs.map(x => [x, edge(x) + 32]).reverse()];
  return (
    plate(box(70, 16, 170, 32, r, 18, 1), WOOD, r) +
    line('M120,32L120,46', 6) +
    plate(
      drawn(
        [
          [120, 42],
          [146, 48],
          [158, 76],
          [162, 120],
          [176, 144],
          [64, 144],
          [78, 120],
          [82, 76],
          [94, 48],
        ],
        r,
        14,
        1.2,
      ),
      CHEESE,
      r,
      4,
    ) +
    line('M100,64Q92,96 90,126', 6, CREAM, { opacity: '.75' }) +
    ring(120, 166, 12, '#E09A28', 4) +
    shape(
      drawn(
        [
          [54, 140],
          [186, 140],
          [188, 156],
          [52, 156],
        ],
        r,
        16,
        1,
      ),
      '#E09A28',
      4,
    ) +
    shape(curve(wobble(tape, r, 0.8)), PAPER, 4) +
    shape(
      poly([
        [70, 210],
        [90, 210],
        [80, 193],
      ]),
      INTRO.green,
      2.6,
    ) +
    numerals('+2,4%', 100, 189, 22, INTRO.green, 4)
  );
};
