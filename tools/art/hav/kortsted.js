'use strict';
const H = require('./haand.js');
const { C, INK, seeded, box, drawn, shape, soft, line, dot } = H;
const { word, oblong, egg, turn } = H;

const VIEW = '0 0 120 100',
  PRINT = '#A98658',
  PENCIL = '#6E5F50',
  THIN = 2.4;

const coast = (r, x1, x2, tone = C.sand, height = 11) =>
  line(
    `M${x1 - 7},96q5,-4 10,0M${x2 - 3},96q5,-4 10,0M${x1 - 3},89l-6,-2M${x2 + 3},89l6,-2`,
    1.8,
    PRINT,
  ) +
  shape(
    `M${x1},97Q${x1 + 2},${97 - height} ${x1 + 16},${97 - height}H${x2 - 16}Q${x2 - 2},${97 - height} ${x2},97Q${(x1 + x2) / 2},100 ${x1},97Z`,
    tone,
    THIN,
  );

const harbour = () => {
  const r = seeded(7103);
  return (
    line('M18,86V98M40,86V98M62,86V98M84,86V98M104,86V98', 6) +
    line('M18,86V97M40,86V97M62,86V97M84,86V97M104,86V97', 2.4, C.woodMid) +
    shape(box(6, 78, 116, 88, r, 26, 0.8), C.wood, THIN) +
    shape('M36,78V42L62,22L88,42V78Z', C.red, 2.6) +
    soft('M37.500,43L62,24L86.500,43V50L62,31L37.500,50Z', C.redDark) +
    shape('M30,45L62,19L94,45L91,51L62,28L33,51Z', C.plum, THIN) +
    shape(box(49, 55, 75, 78, r, 14, 0.4), C.plumDark, THIN) +
    shape('M66,76V58L55,74Z', C.cheese, 1.8) +
    dot(62, 43, 5, C.butter, { stroke: INK, 'stroke-width': '2' }) +
    line('M103,78V30', 3) +
    shape('M104,31L118,36L104,42Z', C.orange, 2) +
    shape(box(13, 57, 28, 70, r, 9, 0.4), C.cream, 2) +
    line('M17,70V78M24,70V78M17,62h7M17,66h4', 2)
  );
};

const lighthouse = () => {
  const r = seeded(7109);
  return (
    coast(r, 24, 98, C.stone, 13) +
    line('M34,89q8,-7 16,-3M78,86q8,-2 12,5', 2, C.iron) +
    soft('M53,22L22,13V33ZM71,22L102,13V33Z', C.butter, { opacity: '.85' }) +
    shape('M52,34H72L78,86H46Z', C.cream, 2.6) +
    soft('M51,45H73L74.300,57H49.700ZM48.500,69H75.500L77,84.500H47Z', C.orange) +
    soft('M66,35.500H71L76.500,84.500H69Z', INK, { opacity: '.13' }) +
    line('M52,34H72L78,86H46Z', 2.6) +
    shape('M58,86V77Q62,72 66,77V86Z', C.plumDark, 1.8) +
    shape(box(46, 29, 78, 35, r, 14, 0.3), C.plum, 2.2) +
    shape(box(54, 15, 70, 29, r, 9, 0.3), C.butter, 2.2) +
    shape('M50,16Q60,11 62,3Q64,11 74,16Z', C.orange, 2.4)
  );
};

const cheese = () => {
  const r = seeded(7121);
  return (
    coast(r, 6, 116, C.sand, 8) +
    shape('M14,91V60Q14,53 21,50L96,17Q106,14 106,24V91Z', C.cheese, 2.6) +
    soft('M99,18Q104.500,18 104.500,25V89.500H97Z', C.cheeseShade) +
    shape('M44,91Q44,62 61,62Q78,62 78,91Z', C.cheeseDeep, THIN) +
    soft('M50,90Q50,69 61,69Q72,69 72,90Z', C.plumDark) +
    [
      [86, 40, 8],
      [62, 47, 5.4],
      [30, 66, 6],
      [92, 66, 5.6],
      [42, 52, 3.2],
    ]
      .map(([x, y, a]) => oblong(x, y, a, a * 0.9, 0, C.cheeseShade, 2.2))
      .join('') +
    line('M20,57L50,43', 2.8, C.cheeseLight) +
    shape(egg(r, 8, 92, 6, 4.4, 0.3, 9), C.cheese, 2) +
    shape(egg(r, 113, 91, 5.4, 5, 0.3, 9), C.cheese, 2)
  );
};

const butter = () => {
  const r = seeded(7127);
  return (
    line('M7,97q5,-4 10,0M103,97q5,-4 10,0', 1.8, PRINT) +
    turn(
      9,
      72,
      40,
      shape('M67,30H78V62H67Z', C.stoneLight, 2.2) +
        shape('M66,4Q72,0 79,4V31H66Z', C.orange, THIN) +
        dot(72.5, 11, 1.7, INK) +
        dot(72.5, 22, 1.7, INK) +
        line('M71,35V56', 2, '#FFFFFF'),
    ) +
    shape(
      'M12,96Q8,84 18,78Q16,66 30,64Q32,50 48,50Q62,42 74,54Q90,52 92,66Q106,68 104,80Q114,86 110,96Q101,100 95,95Q90,90 86,96Q78,100 72,95Q62,99 54,96Q48,92 43,97Q34,100 28,96Q20,99 12,96Z',
      C.butter,
      2.6,
    ) +
    soft(
      'M107,95Q101,97.500 96,93Q90,87 85,94Q78,97.500 72,93Q62,97 54,94Q47,90 42,95.500Q36,97 30,95Q66,92 84,80Q96,74 100,70Q104,74 102.500,80.500Q111,86 107,95Z',
      C.butterShade,
    ) +
    line('M28,72q10,-6 18,1M44,60q9,-8 20,-2M60,76q12,-6 22,0', 2.4) +
    line('M22,80q3,-5 8,-6M38,57q4,-4 9,-4', 2.6, '#FFFBE0') +
    line('M22,66V36', 2.4) +
    shape('M8,40Q10,26 22,26Q34,26 36,40Q29,36 22,40Q15,36 8,40Z', C.red, 2.2) +
    soft('M18,38Q19,30 22,27.500Q25,30 26,38Q24,38 22,39Q20,38 18,38Z', C.cream)
  );
};

const lyingSeal = (x, y, flip, tone, dark) =>
  `<g transform="translate(${x} ${y}) scale(${flip} 1)">${shape('M41,-20Q39,-29 30,-29Q21,-28 19,-20Q14,-11 0,-9Q-14,-9 -19,-15Q-25,-19 -26,-12Q-32,-10 -27,-5Q-14,3 12,3Q30,3 32,-9Q42,-9 41,-20Z', tone, THIN)}${soft('M31,-9Q29,1.500 12,1.500Q-10,1.500 -22,-3.500Q0,0 14,-4Q26,-7 31,-9Z', dark)}${shape('M17,-2Q22,6 14,7Q8,5 9,-2Z', dark, 2)}${dot(33, -21, 2, INK)}${line('M39,-15l7,1M38,-12l6,4', 1.3)}${[
    [2, -5],
    [-8, -5],
    [10, -9],
  ]
    .map(([a, b]) => dot(a, b, 1.5, INK, { opacity: '.5' }))
    .join('')}</g>`;

const seals = () => {
  const r = seeded(7129);
  return (
    coast(r, 4, 116, C.sand, 26) +
    soft('M8,92Q36,84 62,88T112,86L115,96Q60,99 6,96Z', C.sandDark) +
    lyingSeal(41, 73, 1, C.stone, C.stoneDark) +
    lyingSeal(83, 87, -1, C.stoneLight, C.stone) +
    line('M98,70V46', 3) +
    shape(box(86, 32, 112, 53, r, 14, 0.5), C.cream, 2.2) +
    shape('M92,45Q92,37 99,37Q106,37 106,45Z', C.crustLight, 1.8) +
    line('M90,49L108,36', 2.8, C.red) +
    line('M18,71q-2,-9 -6,-11M20,71V58M23,71q1,-7 5,-9', 2.4, C.leafDark)
  );
};

const wheat = () => {
  const r = seeded(7151),
    sail = angle =>
      turn(
        angle,
        76,
        27,
        shape('M75,24V-3H84V20H78Z', C.cream, 2) +
          line('M75,8H84M75,15H84', 1.4, INK, { opacity: '.5' }),
      );
  return (
    line('M4,97q5,-4 10,0M107,97q5,-4 10,0', 1.8, PRINT) +
    shape('M66,64L71,26H81L87,64Z', C.cream, 2.6) +
    soft('M79,28H80L85,63H81Z', C.trimShade) +
    shape('M66,29Q76,12 86,29Z', C.woodDark, 2.2) +
    [28, 118, 208, 298].map(sail).join('') +
    dot(76, 27, 3.4, C.orange, { stroke: INK, 'stroke-width': '2' }) +
    shape('M8,96Q14,66 46,61Q86,54 110,84Q116,92 112,97Q60,100 8,96Z', '#F2BC4B', 2.6) +
    soft('M9.500,95Q12,84 20,76Q40,92 111,91L111,96Q60,98 9.500,95Z', '#DFA235') +
    line(
      'M30,70Q34,84 30,95M48,63Q56,80 52,96M66,61Q78,78 76,96M84,65Q98,80 98,95',
      2,
      C.cheeseDeep,
    ) +
    line('M22,82l3,-5M40,76l3,-5M60,74l3,-5M82,78l3,-5', 2, C.butter) +
    shape(egg(r, 21, 63, 9.5, 9.5, 0.4, 11), C.leafMid, 2.2) +
    shape(egg(r, 36, 57, 8, 8, 0.4, 11), C.leaf, 2.2) +
    line('M21,72v6M36,65v4', 2.4)
  );
};

const wreck = () => {
  const r = seeded(7159);
  return (
    line('M2,97q5,-4 10,0M107,97q5,-4 10,0', 1.8, PRINT) +
    turn(
      -21,
      60,
      70,
      line('M88,52L92,22', 4) +
        line('M88,52L92,22', 1.6, C.wood) +
        shape('M92,24L112,28L106,33L111,40L92,38Z', C.cream, 2) +
        shape('M36,56V42H76V56Z', C.trim, 2.4) +
        [45, 56, 67].map(x => dot(x, 49, 2.6, C.plumDark)).join('') +
        shape('M50,42L49,26L38,17L46,8L62,22L63,42Z', C.orange, 2.4) +
        soft('M49.500,33H62.500V38H50Z', C.cream) +
        shape('M10,54Q56,62 110,54Q104,80 94,88H28Q16,78 10,54Z', C.woodMid, 2.6) +
        soft('M14,64Q58,71 106,63L103,70Q58,77 17,71Z', C.cream) +
        shape('M60,72L70,68L76,75L84,73L82,83L72,86L64,82Z', C.plumDark, 2),
    ) +
    shape(
      drawn(
        [
          [8, 97],
          [15, 82],
          [27, 86],
          [36, 77],
          [50, 89],
          [62, 84],
          [76, 91],
          [88, 78],
          [101, 82],
          [112, 97],
        ],
        r,
        5,
        0.5,
      ),
      C.stoneDark,
      2.6,
    ) +
    soft(
      'M18,84L28,88L22,95.500H11ZM39,80L50,90.500L44,95.500H34ZM90,81L100,84L108,95.500H94Z',
      C.stone,
    ) +
    line('M58,92l5,-3M76,95l5,-3', 2, C.iron)
  );
};

const storm = () => {
  const r = seeded(7177),
    tooth = points => shape(drawn(points, r, 12, 0.8), '#4A4658', THIN);
  return (
    tooth([
      [8, 97],
      [16, 62],
      [24, 70],
      [32, 97],
    ]) +
    tooth([
      [28, 97],
      [38, 72],
      [46, 97],
    ]) +
    tooth([
      [74, 97],
      [84, 66],
      [94, 97],
    ]) +
    tooth([
      [88, 97],
      [102, 56],
      [112, 97],
    ]) +
    line('M17,70l-3,16M101,66l-4,18M84,75l-3,12', 2, '#7C7894') +
    shape('M58,40H72L64,56H73L52,84L57,63H48Z', C.butter, THIN) +
    shape(
      'M18,45Q6,42 9,31Q13,21 25,24Q28,9 44,11Q56,-1 71,8Q88,3 93,19Q108,17 111,30Q113,42 101,45Z',
      '#7680AD',
      2.6,
    ) +
    soft('M19,43.500Q9,41 10,34Q40,42 70,35Q96,32 109.500,31Q111,41 101,43.500Z', '#5B6490') +
    line('M31,22q4,-6 11,-6M66,13q8,-2 13,4', 2.6, '#A5ADD0') +
    line('M36,95q6,-5 12,0t12,0t12,0', 2.2, PRINT)
  );
};

const fogBank = () =>
  soft(
    'M12,80Q1,76 6,65Q1,52 16,49Q17,34 34,37Q44,22 61,29Q78,20 87,35Q104,33 105,49Q118,53 113,66Q118,78 105,81Q96,90 84,84Q70,92 58,85Q42,92 32,84Q20,88 12,80Z',
    '#F7F4F0',
  ) +
  line(
    'M14,81Q1,76 6,65Q1,52 16,49Q17,34 34,37Q44,22 61,29Q78,20 87,35Q104,33 105,49Q118,53 113,66Q118,78 105,81',
    2.2,
    PENCIL,
    { 'stroke-dasharray': '7 5', opacity: '.8' },
  ) +
  line(
    'M16,72q9,-6 18,0t18,0t18,0t18,0t14,-1M22,82q9,-6 18,0t18,0t18,0t16,-1M26,46q7,-5 14,0t14,0',
    2,
    '#B9B2AC',
  ) +
  turn(-5, 60, 56, word('6,0?', 60, 54, 62, 34, PENCIL)) +
  line('M34,73Q58,68 86,71', 2, PENCIL, { opacity: '.7' });

const unknown = () => {
  const r = seeded(7193);
  return (
    coast(r, 18, 104, C.sand, 13) +
    line('M52,86Q50,60 60,34', 8.6) +
    line('M52,86Q50,60 60,34', 4, C.woodMid) +
    line('M49,72l6,1M50.500,60l6,1.500M54,48l6,2', 1.6) +
    shape('M60,34Q46,18 28,30Q24,34 25,42Q36,34 44,38Q52,34 60,34Z', C.leafMid, 2.2) +
    shape('M60,34Q54,12 38,10Q34,10 31,14Q46,18 48,26Q54,28 60,34Z', C.leaf, 2.2) +
    shape('M60,34Q64,12 82,11Q87,12 89,17Q76,18 73,27Q66,28 60,34Z', C.leafMid, 2.2) +
    shape('M60,34Q74,20 90,32Q95,37 93,45Q83,36 76,39Q68,34 60,34Z', C.leaf, 2.2) +
    dot(57, 38, 3.4, C.woodDark, { stroke: INK, 'stroke-width': '1.8' }) +
    dot(64, 39, 3.4, C.woodDark, { stroke: INK, 'stroke-width': '1.8' }) +
    line('M70,87L92,66M92,87L74,76', 3) +
    shape('M69,79L74,83Q84,80 93,63L88,59Q82,74 69,79Z', C.orange, 2.2) +
    line('M76,76l5,5M84,70l5,3', 3, C.cream) +
    shape(box(27, 75, 41, 86, r, 9, 0.3), C.sky, 2) +
    line('M27,79H41', 2.2, C.cream)
  );
};

module.exports = [
  ['kort-havn', VIEW, harbour],
  ['kort-fyr', VIEW, lighthouse],
  ['kort-ost', VIEW, cheese],
  ['kort-smoer', VIEW, butter],
  ['kort-sael', VIEW, seals],
  ['kort-hvede', VIEW, wheat],
  ['kort-vrag', VIEW, wreck],
  ['kort-storm', VIEW, storm],
  ['kort-seks', VIEW, fogBank],
  ['kort-ukendt', VIEW, unknown],
];
