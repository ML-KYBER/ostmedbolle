'use strict';
const H = require('./dele.js');
const { C, INK, CREAM, CHEESE, ORANGE, num, seeded, curve, drawn, box, shape, line, dot } = H;
const { tint, word, bun, cheese, butter, cup } = H;

const GREEN = '#3FB56B';
const RED = '#E0503A';
const LINE = [
  [46, 262],
  [76, 250],
  [104, 264],
  [138, 214],
  [168, 228],
  [200, 180],
];

const arrow = () =>
  line(curve(LINE, false), 8) +
  line(curve(LINE, false), 4, ORANGE) +
  shape('M196,192L206,170L184,176Z', ORANGE, 2.4);

const big = (d, fill) => shape(d, fill, 3.6) + tint(d, '#FFFFFF', 0.12);
const up = () => big('M50,18L82,54H64V82H36V54H18Z', GREEN);
const down = () => big('M50,82L82,46H64V18H36V46H18Z', RED);
const text =
  (value, color = CREAM) =>
  () =>
    word(value, 50, 50, 78, 50, color);

const bell = () => {
  const r = seeded(31);
  return (
    line('M80,0V26', 7) +
    line('M80,0V26', 3, C.woodLight) +
    dot(80, 146, 13, INK) +
    dot(80, 145, 9, C.cheeseShade) +
    shape(
      drawn(
        [
          [80, 24],
          [104, 32],
          [116, 58],
          [122, 104],
          [138, 128],
          [22, 128],
          [38, 104],
          [44, 58],
          [56, 32],
        ],
        r,
        18,
        1.4,
      ),
      CHEESE,
      4.4,
    ) +
    tint('M100,36Q112,58 116,104L130,124H104Q100,80 92,34Z', C.cheeseDeep, 0.5) +
    line('M56,48Q50,72 48,98', 6, C.cheeseLight) +
    shape(box(16, 122, 144, 136, r, 20, 1.2), C.cheeseShade, 4.2) +
    line('M24,127H92', 3, C.cheeseLight) +
    line('M46,104H114', 2.6, INK, { opacity: '.35' })
  );
};
const ring1 = side => {
  const flip = x => (side < 0 ? 100 - x : x);
  return (
    [
      [16, 34, 66],
      [40, 22, 78],
      [64, 10, 90],
    ]
      .map(([x, y1, y2]) =>
        line(`M${num(flip(x))},${y1}Q${num(flip(x + 24))},50 ${num(flip(x))},${y2}`, 8.4),
      )
      .join('') +
    [
      [16, 34, 66],
      [40, 22, 78],
      [64, 10, 90],
    ]
      .map(([x, y1, y2]) =>
        line(`M${num(flip(x))},${y1}Q${num(flip(x + 24))},50 ${num(flip(x))},${y2}`, 3.8, CREAM),
      )
      .join('')
  );
};

module.exports = [
  ['pil', '40 164 172 106', arrow],
  ['bolle', '-14 -10 128 128', () => bun('smile')],
  ['ost', '0 0 100 100', cheese],
  ['smoer', '0 0 100 100', butter],
  ['kaffe', '0 0 100 100', () => cup()],
  ['op', '0 0 100 100', up],
  ['ned', '0 0 100 100', down],
  ['tal58', '0 0 100 100', text('5,8')],
  ['tal42', '0 0 100 100', text('4,2')],
  ['tal60', '0 0 100 100', text('6,0')],
  ['tal39', '0 0 100 100', text('3,9')],
  ['plus', '0 0 100 100', text('+0,4', '#8FE0A6')],
  ['minus', '0 0 100 100', text('-0,3', '#FF9C86')],
  ['kr', '0 0 100 100', text('kr.')],
  ['moerk58', '0 0 100 100', text('5,8', INK)],
  ['moerkkr', '0 0 100 100', text('35', INK)],
  ['klokke', '0 0 160 162', bell],
  ['kling-v', '0 0 100 100', () => ring1(-1)],
  ['kling-h', '0 0 100 100', () => ring1(1)],
];
