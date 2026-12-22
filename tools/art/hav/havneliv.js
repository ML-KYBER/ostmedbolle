'use strict';
const H = require('./haand.js');
const { C, INK, num, seeded, box, drawn, shape, soft, line, dot, ring } = H;
const { faint, tint, nail, egg, rod, hole, planks, word, turn, move } = H;
const { crate } = require('./kajting.js');

const crane = () => {
  const r = seeded(6401),
    lattice =
      'M238,416L262,96M326,416L302,96M244,330H320M250,238H314M256,160H308M244,330L314,238M320,330L250,238M250,238L308,160M314,238L256,160M256,160L302,100M308,160L262,100';
  return (
    line(lattice, 11) +
    line(lattice, 5.4, C.orange) +
    line('M329,404L306,110', 2, C.orangeDark) +
    [
      [230, 252],
      [312, 336],
    ]
      .map(([a, b]) => shape(box(a, 406, b, 420, r, 16, 0.8), C.stone, 3))
      .join('') +
    rod('M300,56L372,40', 7, C.orange) +
    shape(box(346, 34, 386, 76, r, 20, 1), C.iron, 3.2) +
    line('M356,40v30M367,40v30', 2, INK, { opacity: '.4' }) +
    line('M262,14L10,26M262,14L372,34', 2.6) +
    shape(
      drawn(
        [
          [4, 24],
          [262, 42],
          [262, 60],
          [4, 34],
        ],
        r,
        34,
        0.8,
      ),
      C.orange,
      3.2,
    ) +
    line(
      'M30,28l16,9M62,30l16,10M94,32l18,11M128,35l18,11M162,37l18,12M198,39l18,13M46,29l-16,6M78,31l-16,8M112,34l-18,8M146,36l-18,9M180,38l-18,11M216,41l-18,11',
      2,
      INK,
      { opacity: '.5' },
    ) +
    rod('M262,44V12', 5, C.orange) +
    shape(box(232, 44, 330, 98, r, 26, 1.2), C.cheese, 3.4) +
    soft('M234,84H328V96H234Z', C.cheeseShade) +
    shape(box(224, 36, 338, 47, r, 26, 0.8), C.plum, 3) +
    shape(box(242, 54, 288, 82, r, 16, 0.7), 'var(--rude, #CFEAFA)', 2.8) +
    `<g transform="translate(266 81) scale(.36)">${H.closedEyes(H.bun(r, 0, 0, 84, 'smile'))}</g>` +
    line('M242.500,82H288', 3) +
    line('M247,62l8,-6', 2.2, '#FFFFFF') +
    shape(box(298, 56, 318, 96, r, 14, 0.6), C.cheeseLight, 2.6) +
    dot(313, 78, 2, INK) +
    line('M24,30V104', 3) +
    ring(24, 30, 6, C.iron, 2.6) +
    shape('M18,100h12v12h-12Z', C.iron, 2.6) +
    `<g class="last">${line('M24,112L-2,146M24,112L50,146', 2.8)}${crate(r, -14, 146, 76, 52, C.woodLight, { gap: 17 })}${shape('M8,184L42,184L42,160Q24,164 8,184Z', C.cheese, 2.4)}${dot(31, 175, 3.2, C.cheeseShade)}${dot(21, 179, 2, C.cheeseShade)}</g>`
  );
};

const wedge = (x, y, w, h, tone = C.cheese) =>
  shape(
    `M${x},${y}L${x + w},${y}L${x + w},${y - h}Q${x + w * 0.4},${y - h * 0.9} ${x},${y}Z`,
    tone,
    2.6,
  ) +
  soft(`M${x + 6},${y - 1.6}H${x + w - 1.4}V${y - 5}Z`, C.cheeseShade) +
  dot(x + w * 0.72, y - h * 0.45, w * 0.09, C.cheeseShade) +
  dot(x + w * 0.45, y - h * 0.26, w * 0.055, C.cheeseShade);

const wheel = (r, x, y, w, h, side, face) =>
  shape(`M${x - w},${y - h}V${y}Q${x},${y + w * 0.34} ${x + w},${y}V${y - h}Z`, side, 2.8) +
  shape(egg(r, x, y - h, w, w * 0.3, 0.5), face, 2.6) +
  line(
    `M${x - w * 0.6},${num(y - h - w * 0.06)}q${num(w * 0.3)},${num(-w * 0.12)} ${num(w * 0.6)},${num(-w * 0.12)}`,
    2.2,
    '#FFFFFF',
    { opacity: '.7' },
  );

const stall = () => {
  const r = seeded(6421),
    stripes = 8,
    w = 232 / stripes;
  let cloth = '',
    skirt = '';
  for (let i = 0; i < stripes; i++) {
    const a = 14 + i * w,
      top = x => 30 + ((x - 14) / 232) * 200,
      tone = i % 2 ? C.cream : C.orange,
      dark = i % 2 ? C.trimShade : C.orangeDark;
    cloth += soft(`M${num(top(a))},20L${num(top(a + w))},20L${num(a + w)},66H${num(a)}Z`, tone);
    skirt +=
      shape(
        `M${num(a)},64H${num(a + w)}V76Q${num(a + w)},88 ${num(a + w / 2)},88Q${num(a)},88 ${num(a)},76Z`,
        tone,
        2.4,
      ) + soft(`M${num(a + 1.4)},65.500H${num(a + w - 1.4)}V70H${num(a + 1.4)}Z`, dark);
  }
  return (
    rod('M28,230V70', 6, C.woodMid) +
    rod('M232,230V70', 6, C.woodMid) +
    tint('M31,74H229V158H31Z', C.plumDark, 0.9) +
    shape(box(40, 116, 220, 123, r, 24, 0.6), C.woodMid, 2.6) +
    wheel(r, 66, 114, 16, 11, C.red, C.cheese) +
    wedge(92, 116, 26, 17, C.cheeseLight) +
    wheel(r, 144, 114, 18, 9, C.cheeseShade, C.butter) +
    wheel(r, 144, 103, 14, 8, C.crustShade, C.cheese) +
    shape('M178,116V104Q178,99 183,99H193Q198,99 198,104V116Z', C.leaf, 2.4) +
    line('M178,105H198', 2.2) +
    shape('M206,116q-4,-12 4,-14q8,2 4,14Z', C.butter, 2.2) +
    wheel(r, 74, 154, 27, 16, C.cheeseShade, C.cheese) +
    hole(64, 139, 4, 2.4) +
    hole(82, 137, 3, 1.8) +
    wedge(108, 158, 44, 28) +
    shape('M170,158V152H206V158Z', C.iron, 2.6) +
    line('M188,152V136M170,136H206', 3) +
    shape('M162,136H182Q180,144 172,144Q164,144 162,136Z', C.stoneLight, 2.4) +
    shape('M194,136H214Q212,144 204,144Q196,144 194,136Z', C.stoneLight, 2.4) +
    wedge(196, 136, 16, 10) +
    cloth +
    line('M30,20H230M30,20L14,66M230,20L246,66', 3.2) +
    line(
      Array.from({ length: stripes - 1 }, (_, i) => {
        const x = 14 + (i + 1) * w;
        return `M${num(30 + ((x - 14) / 232) * 200)},20L${num(x)},66`;
      }).join(''),
      1.6,
      INK,
      { opacity: '.35' },
    ) +
    skirt +
    shape(box(26, 12, 234, 23, r, 26, 0.8), C.woodMid, 3) +
    shape(box(18, 158, 242, 172, r, 30, 1), C.woodLight, 3.2) +
    soft('M21,167H239V170.500H21Z', C.woodMid) +
    shape(box(26, 172, 234, 236, r, 30, 1.2), C.wood, 3.2) +
    planks(r, 26, 173, 234, 235, 23, C.wood, C.woodMid) +
    tint('M28,173.500H232V181H28Z', INK, 0.2) +
    turn(
      2,
      130,
      205,
      soft(box(91, 191, 177, 226, r, 20, 0.8), INK) +
        shape(box(87, 187, 173, 222, r, 20, 0.8), C.cream, 3) +
        word('Ost', 130, 204, 62, 28),
    ) +
    soft('M206,236V224Q206,216 213,216Q220,216 220,224V236Z', INK) +
    dot(210.5, 227, 1.5, '#FFFFFF') +
    dot(215.5, 227, 1.5, '#FFFFFF') +
    dot(199, 233.5, 1.8, C.cheese) +
    dot(194, 234.5, 1.2, C.cheese)
  );
};

const BRONZE = '#B9793C',
  BRONZE_LIGHT = '#E0A964',
  BRONZE_DARK = '#8A5428',
  PATINA = '#7CC2A6';

const statue = () => {
  const r = seeded(6437);
  const bird =
    rod('M54,104V122M72,102V122', 3.6, BRONZE) +
    shape('M42,125Q50,116 62,124Q70,116 84,125Z', BRONZE_DARK, 2.6) +
    shape('M30,82Q14,96 4,112Q18,112 34,100Z', BRONZE_DARK, 2.8) +
    shape('M44,40Q34,52 28,70Q22,92 40,102Q62,112 82,98Q98,84 92,62Q88,48 82,42Z', BRONZE, 3.2) +
    soft('M46,103Q66,109 81,96.500Q96,82 90.500,63Q84,92 46,103Z', BRONZE_DARK) +
    shape('M44,56Q24,72 14,104Q30,104 44,92Q56,80 54,62Z', BRONZE, 2.8) +
    line('M44,68Q36,84 26,96M50,72Q46,84 38,93', 2.2, BRONZE_DARK) +
    line('M70,58Q80,62 82,74', 3.4, BRONZE_LIGHT) +
    shape('M40,34Q36,10 60,6Q82,4 86,22Q88,36 82,46Q62,54 44,46Z', BRONZE, 3.2) +
    line('M46,24Q48,13 58,11', 3.4, BRONZE_LIGHT) +
    shape('M83,13Q98,8 109,11Q115,14 112,22Q108,20 100,22Q92,25 85,26Z', BRONZE_LIGHT, 2.8) +
    line('M87,19Q98,15 108,17', 1.8, BRONZE_DARK) +
    line('M62,14L79,17', 3.4) +
    line('M67,22q5,4 10,1', 2.4) +
    soft('M31,75q3,9 -2,18q-4,-1 -4,-5ZM60,100q5,8 9,1ZM43,40q4,4 11,4l-3,6Z', PATINA) +
    soft('M47,54q4,-3 6,1l-1,12q-3,2 -3,-3l-1,-4Z', '#FFFFFF');
  return (
    shape(box(12, 222, 118, 240, r, 30, 1), C.stoneDark, 3.2) +
    shape(box(24, 146, 106, 223, r, 30, 1), C.stone, 3.2) +
    soft('M92,148H104.500V221.500H90Z', C.stoneDark) +
    shape(box(16, 130, 114, 147, r, 30, 1), C.stoneLight, 3.2) +
    soft('M18,141H112V145.500H18Z', C.stoneDark) +
    faint('M30,158l9,2M96,212l6,-8M34,214h10M22,231h16', 1.8, 0.3) +
    soft('M18,139q6,6 9,1t9,2t7,-2l0,-7h-25Z', PATINA, { opacity: '.6' }) +
    shape(box(33, 164, 97, 198, r, 20, 0.7), BRONZE_LIGHT, 2.6) +
    word('Mågens', 65, 181, 52, 26, '#4A2C17') +
    nail(37, 168) +
    nail(93, 168) +
    nail(37, 194) +
    nail(93, 194) +
    shape('M24,222Q22,208 32,206Q34,214 30,222ZM30,222Q34,204 44,206Q44,216 34,222Z', C.leaf, 2.2) +
    dot(33, 205, 4, C.cheese, { stroke: INK, 'stroke-width': '1.8' }) +
    move(4, 7, bird)
  );
};

module.exports = [
  ['kran', '-16 4 406 416', crane, true],
  ['ostebod', '8 8 244 228', stall, true],
  ['statue', '6 6 124 234', statue, true],
];
module.exports.bronze = { BRONZE, BRONZE_LIGHT, BRONZE_DARK, PATINA };
