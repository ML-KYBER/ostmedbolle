'use strict';
const H = require('./dele.js');
const {
  C,
  INK,
  CREAM,
  CHEESE,
  ORANGE,
  num,
  seeded,
  box,
  drawn,
  curve,
  shape,
  soft,
  line,
  ring,
  dot,
  tint,
} = H;
const { star } = require('../gade.js');

const fighter = (color, dark, seed, flip) => () => {
  const r = seeded(seed);
  const side = flip ? -1 : 1;
  const at = (x, y) => `${num(120 + side * x)},${num(y)}`;
  const tail = (dy, turn) =>
    shape(
      `M${at(-92, 92)}Q${at(-126, 84 + dy)} ${at(-150, 100 + dy + turn)}L${at(-138, 116 + dy)}Q${at(-118, 104 + dy)} ${at(-90, 108)}Z`,
      color,
      5,
    );
  return (
    tail(-14, -8) +
    tail(14, 8) +
    H.facelessBun(r, 120, 208, 210, 'smile') +
    shape(
      `M${at(-94, 88)}Q${at(-60, 72)} ${at(0, 70)}Q${at(60, 72)} ${at(94, 88)}L${at(100, 114)}Q${at(56, 98)} ${at(0, 96)}Q${at(-56, 98)} ${at(-100, 114)}Z`,
      color,
      5.4,
    ) +
    tint(
      `M${at(-96, 102)}Q${at(-56, 88)} ${at(0, 86)}Q${at(56, 88)} ${at(97, 103)}L${at(100, 112)}Q${at(56, 97)} ${at(0, 95)}Q${at(-56, 97)} ${at(-100, 112)}Z`,
      dark,
      0.55,
    ) +
    ring(120 + side * 30, 84, 10, CREAM, 4) +
    line(`M${at(-46, 100)}L${at(-14, 111)}M${at(46, 100)}L${at(14, 111)}`, 8)
  );
};
const medal = () => {
  const r = seeded(7);
  return (
    shape(
      drawn(
        [
          [112, 0],
          [164, 0],
          [178, 116],
          [122, 116],
        ],
        r,
        22,
        1.6,
      ),
      ORANGE,
      7,
    ) +
    shape(
      drawn(
        [
          [236, 0],
          [188, 0],
          [174, 116],
          [230, 116],
        ],
        r,
        22,
        1.6,
      ),
      ORANGE,
      7,
    ) +
    line('M138,6L150,110M212,6L200,110', 8, CREAM, { opacity: '.85' }) +
    shape(box(146, 104, 204, 134, r, 14, 1.2), CHEESE, 7) +
    ring(175, 248, 118, C.cheeseShade, 9) +
    dot(175, 243, 107, CHEESE) +
    `<circle cx="175" cy="244" r="88" fill="none" stroke="${C.cheeseDeep}" stroke-width="6"/>` +
    line('M96,214Q112,164 160,150', 11, '#FFE0A6') +
    shape(curve(star(175, 250, 66, 25, 4)), CREAM, 7)
  );
};
const burst = () =>
  shape(
    `M${star(200, 200, 192, 128, 15)
      .map(([x, y], i) => {
        const pull = i % 2 ? 1 : [1, 0.9, 1.02, 0.86][(i / 2) % 4];
        return `${num(200 + (x - 200) * pull)},${num(200 + (y - 200) * pull)}`;
      })
      .join('L')}Z`,
    CREAM,
    8,
  );
const dots = () => {
  let all = '';
  for (let row = 0; row < 9; row++)
    for (let column = 0; column < 9; column++)
      all += dot(20 + column * 45 + (row % 2) * 22, 20 + row * 45, 4 + row * 1.35, '#FFFFFF');
  return `<g opacity=".28">${all}</g>`;
};
const strip = color => () => shape(box(6, 6, 54, 34, seeded(3), 14, 2), color, 5);
const curl = color => () =>
  line('M8,30Q18,6 28,24Q38,42 50,14', 13) + line('M8,30Q18,6 28,24Q38,42 50,14', 7, color);

module.exports = [
  ['kaemper-ost', '-34 0 300 216', fighter(ORANGE, '#C9420F', 11, false)],
  ['kaemper-blaa', '-26 0 300 216', fighter('#3F9BD8', '#1F5F93', 12, true)],
  ['medalje', '40 0 270 376', medal],
  ['brag', '0 0 400 400', burst],
  ['prikker', '0 0 400 400', dots],
  ['konfetti-ost', '0 0 60 40', strip(CHEESE)],
  ['konfetti-blaa', '0 0 60 40', strip('#7CC8F2')],
  ['konfetti-rosa', '0 0 60 40', strip('#FF9AC8')],
  ['konfetti-lys', '0 0 60 40', strip(CREAM)],
  ['serpentin-orange', '0 0 58 44', curl(ORANGE)],
  ['serpentin-groen', '0 0 58 44', curl('#5FA873')],
];
