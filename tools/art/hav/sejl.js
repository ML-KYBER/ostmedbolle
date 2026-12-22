'use strict';
const H = require('./haand.js');
const { C, INK, num, shape, soft, line, dot, star, fine } = H;
const { oblong, rod } = H;

const VIEW = '0 0 340 330';

const LUFF = 170,
  TOP = 26,
  FOOT = 192;
const leech = t => {
  const p = [
      [LUFF - 4, TOP],
      [106, 96],
      [42, 182],
    ],
    u = 1 - t;
  return [0, 1].map(k => u * u * p[0][k] + 2 * u * t * p[1][k] + t * t * p[2][k]);
};
const leechAt = y => {
  let lo = 0,
    hi = 1;
  for (let i = 0; i < 24; i++) {
    const m = (lo + hi) / 2;
    if (leech(m)[1] < y) lo = m;
    else hi = m;
  }
  return leech(lo)[0];
};
const SAIL = `M${LUFF},${TOP + 2}Q${LUFF},${TOP - 5} ${LUFF - 5},${TOP}Q106,96 42,180Q37,188 47,190L160,${FOOT + 9}Q${LUFF},${FOOT + 10} ${LUFF},${FOOT}Z`;
const boom = () =>
  rod('M178,207L40,194', 4.6, C.wood) + line('M52,195v6M108,200v6M160,205v5', 3.4, C.rope);
const luffRings = () =>
  [48, 82, 118, 154, 188]
    .map(y => line(`M${LUFF - 3},${y}Q${LUFF + 8},${y - 3} ${LUFF + 14},${y + 1}`, 2.4))
    .join('');
const rim = `<path d="${SAIL}" fill="none" stroke="${INK}" stroke-width="3.4"/>`;
const shadeBand = (color, opacity = 1) =>
  soft(
    `M49,180Q104,182 ${LUFF - 2},172V${FOOT}Q${LUFF - 2},${FOOT + 8} 160,${FOOT + 7.4}L47,188.400Q41,187 46,180Z`,
    color,
    {
      opacity: String(opacity),
    },
  );
const seams = (color = INK, opacity = 0.2) => {
  const at = y =>
    `M${num(leechAt(y) + 3)},${y}Q${num((leechAt(y) + LUFF) / 2)},${y + 7} ${LUFF - 3},${y - 2}`;
  return line(at(76) + at(122) + at(162), 2, color, { opacity: String(opacity) });
};

const cheeseSail = () => {
  const holes = [
      [136, 164, 14],
      [92, 168, 10.5],
      [146, 116, 11],
      [112, 134, 7],
      [154, 74, 7],
      [68, 178, 5],
    ],
    cut = holes
      .map(([x, y, a]) => `M${x - a},${y}a${a},${a} 0 1 0 ${a * 2},0a${a},${a} 0 1 0 ${-a * 2},0Z`)
      .join('');
  return (
    boom() +
    `<path d="${SAIL}${cut}" fill="${C.cheese}" fill-rule="evenodd"/>` +
    line('M152,56Q132,90 110,116M100,130L92,140', 4, C.cheeseLight) +
    soft(
      `M158,31L168,29V${FOOT}Q168,199 160,199L150,198Q163,180 163,120Q164,70 158,40Z`,
      C.cheeseShade,
      { opacity: '.55' },
    ) +
    holes
      .map(
        ([x, y, a]) =>
          line(
            `M${num(x - a * 0.95)},${num(y - a * 0.1)}A${a},${a} 0 0 1 ${num(x + a * 0.8)},${num(y - a * 0.6)}`,
            6,
            C.cheeseShade,
          ) +
          `<circle cx="${x}" cy="${y}" r="${a}" fill="none" stroke="${INK}" stroke-width="2.6"/>`,
      )
      .join('') +
    rim +
    luffRings()
  );
};

const ryeSail = () => {
  const spots = Array.from({ length: 46 }, (_, i) => {
    const y = 48 + ((i * 41.3) % 142),
      left = leechAt(Math.min(y, 180)) + 15,
      x = left + (((i * 67.7) % 100) / 100) * Math.max(0, 158 - left);
    return left < 158 && y < 186
      ? oblong(
          x,
          y,
          3.2,
          1.8,
          (i * 53) % 180,
          i % 3 === 0 ? C.crumb : i % 3 === 1 ? C.ryeDark : C.cheeseDeep,
        )
      : '';
  }).join('');
  return (
    boom() +
    soft(SAIL, C.ryeDark) +
    soft('M161,44Q116,112 62,176L158,187Q161,187 161,180Z', C.ryeLight) +
    spots +
    line('M152,68Q134,98 112,126', 3, '#B98566') +
    rim +
    luffRings()
  );
};

const stripedSail = () => {
  const cuts = [26, 52, 78, 104, 130, 156, 184];
  let bands = '';
  for (let i = 0; i < cuts.length - 1; i++) {
    const a = cuts[i],
      b = cuts[i + 1];
    bands += soft(
      `M${num(leechAt(a) + 0.6)},${a}L${LUFF - 1},${a}V${b + 1}H${num(leechAt(b) + 0.6)}Z`,
      i % 2 ? C.cream : C.orange,
    );
  }
  return (
    boom() +
    soft(SAIL, C.orange) +
    bands +
    soft(`M46,184H${LUFF - 1}V${FOOT}Q169,199 160,199L47,188.400Z`, C.orange) +
    shadeBand(INK, 0.12) +
    seams(INK, 0.16) +
    rim +
    luffRings()
  );
};

const flagSail = () => {
  const a = 118,
    b = 142;
  return (
    boom() +
    soft(SAIL, '#D9303A') +
    soft(`M118,78L142,52V198.500L118,196.500Z`, C.white) +
    soft(`M${num(leechAt(a) + 0.6)},${a}H${LUFF - 1}V${b}H${num(leechAt(b) + 0.6)}Z`, C.white) +
    shadeBand(INK, 0.13) +
    seams(INK, 0.14) +
    rim +
    luffRings()
  );
};

const starSail = () => {
  const spots = [
    [146, 84, 11],
    [116, 122, 9],
    [148, 138, 13],
    [84, 162, 11],
    [122, 172, 8],
    [152, 52, 6],
  ];
  return (
    boom() +
    soft(SAIL, C.navy) +
    shadeBand(C.navyDark) +
    seams('#8FA3DA', 0.3) +
    spots
      .map(([x, y, a], i) => shape(fine(star(x, y, a, a * 0.5, 5, i * 0.3)), C.cheeseLight, 2.2))
      .join('') +
    [
      [132, 104],
      [158, 108],
      [100, 146],
      [106, 182],
      [66, 178],
      [140, 188],
    ]
      .map(([x, y]) => dot(x, y, 1.8, C.butterLight))
      .join('') +
    rim +
    luffRings()
  );
};

module.exports = [
  ['sejl-ost', VIEW, cheeseSail, true],
  ['sejl-rugbroed', VIEW, ryeSail, true],
  ['sejl-stribet', VIEW, stripedSail, true],
  ['sejl-dannebrog', VIEW, flagSail, true],
  ['sejl-stjerner', VIEW, starSail, true],
];
