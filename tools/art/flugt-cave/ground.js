import {
  CAVE,
  EMBER,
  INK,
  curve,
  dimCrack,
  dot,
  line,
  num,
  oval,
  path,
  sample,
  seeded,
  shape,
  vertical,
  wave,
  wobble,
  wrap,
} from './paint.js';

const GROUND_TOP = wave(400, 10, [
  [1.4, 2],
  [0.9, 6],
]);

const groundFill = id =>
  vertical(id, 10, 160, [
    [0, CAVE.rockTop],
    [0.22, CAVE.rock],
    [0.75, CAVE.dark],
    [1, CAVE.dark],
  ]);

export const ground = () => {
  const r = seeded(307);
  const top = sample(400, GROUND_TOP, 10);
  const fill = `${path(top)}L${num(top[top.length - 1][0])},170L${num(top[0][0])},170Z`;
  const details =
    dimCrack('M56,16L64,26L62,38L74,46L78,60M62,38L52,48') +
    dimCrack('M262,16L258,28L266,40L262,52L272,62L270,74') +
    line('M110,66Q150,60 190,68M300,104Q340,98 380,106M20,120Q60,114 96,122', 2, INK, {
      opacity: '.22',
    }) +
    shape(curve(wobble(oval(150, 13, 9, 5, 12), r, 0.6)), CAVE.edge, 2.4) +
    shape(curve(wobble(oval(330, 12, 6, 4, 10), r, 0.5)), CAVE.edge, 2.2) +
    shape(curve(wobble(oval(392, 13, 7, 4, 10), r, 0.5)), CAVE.edge, 2.2) +
    dot(200, 40, 2, CAVE.edge) +
    dot(34, 60, 2.4, CAVE.edge) +
    dot(352, 48, 1.8, CAVE.edge);
  return (
    groundFill('g-grund') +
    `<path d="${fill}" fill="url(#g-grund)"/>` +
    wrap(400, details) +
    line(path(top.map(([x, y]) => [x, y + 6])), 5, CAVE.edge, { opacity: '.9' }) +
    line(path(top), 3.6)
  );
};

export const edge = () => {
  const lip = [
    [-4, 10],
    [20, 10.4],
    [32, 11.5],
    [40, 16],
    [44, 26],
  ];
  const face = [
    [44, 26],
    [41, 52],
    [45, 80],
    [40, 108],
    [45, 136],
    [42, 170],
  ];
  const outline = curve([...lip, ...face], false);
  return (
    groundFill('g-kant') +
    `<path d="${outline}L-4,170Z" fill="url(#g-kant)"/>` +
    line(
      curve(
        [
          [40, 40],
          [37, 70],
          [41, 100],
          [37, 130],
          [40, 160],
        ],
        false,
      ),
      10,
      EMBER,
      {
        opacity: '.22',
      },
    ) +
    line(
      curve(
        [
          [42, 46],
          [40, 74],
          [43, 104],
          [40, 136],
        ],
        false,
      ),
      2,
      EMBER,
      { opacity: '.7' },
    ) +
    dimCrack('M14,30L22,44L16,58') +
    line(
      curve(
        lip.map(([x, y]) => [x - (x > 30 ? 3 : 0), y + 6]),
        false,
      ),
      5,
      CAVE.edge,
    ) +
    line(outline, 3.6)
  );
};
