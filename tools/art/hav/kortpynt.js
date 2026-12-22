'use strict';
const H = require('./haand.js');
const { C, INK, num, shape, soft, line, dot, ring } = H;
const { oblong } = H;

const PRINT = '#A98658';

const boatAbove = () =>
  shape('M30,3Q47,18 47,38Q47,54 38,57H22Q13,54 13,38Q13,18 30,3Z', C.crustLight, 2.6) +
  shape('M30,13Q40,23 40,38Q40,49 35,51H25Q20,49 20,38Q20,23 30,13Z', C.crumb, 2) +
  shape('M20.500,42H39.500V47H20.500Z', C.woodMid, 1.6) +
  shape('M30,20Q19,27 7,46Q20,43 30,35Z', C.cheese, 2.2) +
  dot(22, 36, 2, C.cheeseShade) +
  dot(26.5, 29, 1.4, C.cheeseShade) +
  dot(30, 20, 2.8, C.orange, { stroke: INK, 'stroke-width': '1.8' }) +
  [
    [43, 28, 70],
    [44, 42, 90],
    [39, 17, 55],
    [16.5, 50, 100],
  ]
    .map(([x, y, a]) => oblong(x, y, 2.4, 1.3, a, C.seed))
    .join('');

const rose = () => {
  const at = (angle, d) => [
    80 + d * Math.sin((angle * Math.PI) / 180),
    80 - d * Math.cos((angle * Math.PI) / 180),
  ];
  const point = (angle, long, half, a, b) => {
    const tip = at(angle, long),
      left = at(angle - 45, half),
      right = at(angle + 45, half),
      path = p => `M80,80L${p.map(num)}L${tip.map(num)}Z`;
    return shape(path(left), a, 2.2) + shape(path(right), b, 2.2);
  };
  const ticks = Array.from({ length: 32 }, (_, i) => {
    const a = i * 11.25;
    return i % 4 ? `M${at(a, 57).map(num)}L${at(a, 62).map(num)}` : '';
  }).join('');
  return (
    ring(80, 80, 66, '#FBF2DC', 2.6) +
    `<circle cx="80" cy="80" r="54" fill="none" stroke="${PRINT}" stroke-width="1.8"/>` +
    line(ticks, 2, PRINT) +
    [45, 135, 225, 315].map(a => point(a, 50, 15, C.cream, C.sky)).join('') +
    [90, 180, 270].map(a => point(a, 66, 17, C.cheese, C.cheeseShade)).join('') +
    point(0, 72, 17, C.orange, C.orangeDark) +
    ring(80, 80, 8.5, C.crustLight, 2.4) +
    line('M75,78q4,-4 9,-1', 2, C.crumb) +
    soft('M75,82q5,3 10,0v2q-5,3 -10,0Z', C.cheese)
  );
};

const monster = () => {
  const arm = d => line(d, 14) + line(d, 9.4, C.cheese),
    pads = list =>
      list
        .map(([x, y]) =>
          dot(x, y, 1.9, C.cheeseLight, { stroke: C.cheeseShade, 'stroke-width': '1.2' }),
        )
        .join('');
  return (
    arm('M56,82Q30,84 24,58Q22,40 34,38Q43,40 38,50') +
    arm('M104,82Q130,84 136,58Q138,40 126,38Q117,40 122,50') +
    arm('M60,90Q42,102 22,94Q8,86 14,76') +
    arm('M100,90Q118,102 138,94Q152,86 146,76') +
    pads([
      [25, 62],
      [27, 48],
      [135, 62],
      [133, 48],
      [30, 96],
      [18, 90],
      [130, 96],
      [142, 90],
    ]) +
    arm('M66,92Q62,100 54,104') +
    arm('M94,92Q98,100 106,104') +
    shape(
      'M48,92Q42,68 48,44Q52,14 80,12Q108,14 112,44Q118,68 112,92Q106,100 100,92Q94,86 90,95Q84,106 78,96Q72,88 67,96Q58,104 48,92Z',
      C.cheese,
      2.8,
    ) +
    soft(
      'M110,48Q115,70 110,90Q106,96 101,90Q94,83 89,93Q84,102 79,94Q72,85 66,94Q58,101 50,91Q48,84 48,78Q74,88 94,76Q108,66 110,48Z',
      C.cheeseShade,
    ) +
    line('M54,42Q58,24 70,20', 3.6, C.cheeseLight) +
    oblong(86, 24, 5, 4, 0, C.cheeseShade, 2) +
    oblong(101, 33, 3.4, 3, 0, C.cheeseShade, 1.8) +
    oblong(57, 80, 4, 3.4, 0, C.cheeseDeep, 1.8) +
    oblong(68, 52, 9, 10.5, 0, '#FFFDF7', 2.4) +
    oblong(93, 52, 9, 10.5, 0, '#FFFDF7', 2.4) +
    dot(70, 55, 5, INK) +
    dot(91, 55, 5, INK) +
    dot(68, 52.5, 1.9, '#FFFFFF') +
    dot(89, 52.5, 1.9, '#FFFFFF') +
    line('M57,41Q64,40 71,34M104,41Q97,40 90,34', 3) +
    line('M72,75q3,-4 6,0t6,0t6,0', 2.6) +
    shape('M114,20q6,8 0,12q-6,-4 0,-12Z', C.sky, 1.8) +
    line('M2,106q6,-5 12,0t12,0t12,0t12,0t12,0t12,0t12,0t12,0t12,0t12,0t12,0t12,0', 2.4, PRINT)
  );
};

const waves = () =>
  line('M6,14q7,-9 14,0q7,-9 14,0M40,27q7,-9 14,0q7,-9 14,0M10,36q6,-8 12,0q6,-8 12,0', 2.4, PRINT);

module.exports = [
  ['kort-jolle', '0 0 60 60', boatAbove],
  ['kort-rose', '0 0 160 160', rose],
  ['kort-krakost', '0 0 160 110', monster],
  ['kort-boelger', '0 0 80 40', waves],
];
