'use strict';
const fs = require('fs');
const path = require('path');
const H = require('./haand.js');
const { C, INK, num, seeded, shape, soft, line, dot, ring, bun } = H;
const { oblong, limb, hand, shoes, turn, egg, hole } = H;

const VIEW = '0 0 120 160';

const sunflowerSeed = (x, y, angle, size = 1) =>
  turn(
    angle,
    x,
    y,
    shape(
      `M${x},${num(y - 6 * size)}Q${num(x + 4 * size)},${y} ${x},${num(y + 5 * size)}Q${num(x - 4 * size)},${y} ${x},${num(y - 6 * size)}Z`,
      '#4B3A33',
      1.6,
    ) + line(`M${x},${num(y - 2.6 * size)}V${num(y + 2 * size)}`, 1.4, C.cream),
  );

const miller = () => {
  const r = seeded(6907);
  const dark = [
    ['#F0AE55', '#C98744'],
    ['#FFE0A6', '#E8B77A'],
    ['#E0AA72', '#B87D4C'],
    ['#FFB43F', '#FFD27A'],
  ].reduce(
    (art, [from, to]) => art.split(from).join(to),
    bun(r, 60, 118, 80, 'smile').replace(/<ellipse[^>]*fill="#B47A3E"\/>/g, ''),
  );
  return (
    limb('M23,104Q8,110 14,122', '#B87D4C') +
    shoes(
      r,
      [
        [48, 46],
        [72, 74],
      ],
      160,
      C.woodDark,
    ) +
    dark +
    sunflowerSeed(27, 84, 24) +
    sunflowerSeed(35, 73, 38) +
    sunflowerSeed(93, 83, -26) +
    sunflowerSeed(85, 73, -42) +
    sunflowerSeed(60, 72, 6, 0.9) +
    shape('M36,103H84L88,121Q74,128 60,127Q46,128 32,121Z', C.cream, 2.8) +
    soft('M78,105H83L86,120Q78,124 72,124.500Z', C.trimShade) +
    line('M36,104Q28,98 24,90M84,104Q92,98 96,90', 5) +
    line('M36,104Q28,98 24,90M84,104Q92,98 96,90', 2, C.cream) +
    shape('M50,110H70L69,121H51Z', C.trim, 2) +
    shape('M20,64Q16,46 34,41Q60,29 88,41Q104,46 100,64Q80,55 60,55Q40,55 20,64Z', C.white, 3.2) +
    soft('M86,43Q101,47 98,61Q92,58 86,57Q90,50 86,43Z', C.trimShade) +
    shape(
      'M19,65Q40,54 60,54Q80,54 101,65Q99,71 95,70Q78,63 60,63Q42,63 25,70Q21,71 19,65Z',
      C.stoneLight,
      2.8,
    ) +
    line('M38,43q-2,6 0,10M60,37v13M82,43q2,6 0,10', 2, C.trimShade) +
    soft(
      'M44,98q6,-3 10,1q-5,4 -10,-1ZM24,96q4,-4 8,0q-3,4 -8,0ZM80,91q5,-3 9,1q-5,4 -9,-1Z',
      '#FFFFFF',
      { opacity: '.9' },
    ) +
    limb('M97,104Q110,102 108,88', '#B87D4C') +
    line('M106,98L103,52', 4.4) +
    line('M106,98L103,52', 1.8, C.leafMid) +
    [
      [103, 44, 0],
      [98, 50, -34],
      [108, 49, 34],
      [98, 59, -34],
      [109, 58, 34],
    ]
      .map(([x, y, a]) => oblong(x, y, 3.2, 6, a, C.cheese, 1.8))
      .join('') +
    hand(107, 88, '#B87D4C') +
    hand(14, 122, '#B87D4C') +
    dot(12, 134, 2.4, '#FFFFFF') +
    dot(18, 141, 1.8, '#FFFFFF') +
    dot(9, 146, 1.5, '#FFFFFF') +
    dot(20, 36, 2.6, '#FFFFFF') +
    dot(28, 30, 1.8, '#FFFFFF')
  );
};

const FUR = '#B7ABB8',
  FUR_DARK = '#948799',
  FUR_LIGHT = '#E3DAE2',
  EAR = '#FFB3C0';

const mouse = () => {
  const r = seeded(6911);
  return (
    line('M84,146Q112,150 112,128Q111,112 100,114', 6) +
    line('M84,146Q112,150 112,128Q111,112 100,114', 2.8, EAR) +
    shape('M36,112Q24,136 32,152Q60,162 88,152Q96,136 84,112Z', FUR, 3.2) +
    soft('M46,114Q38,140 48,154Q60,156 72,154Q82,140 74,114Z', FUR_LIGHT) +
    shape('M34,151Q34,145 44,146Q54,148 54,158H32Q30,154 34,151Z', EAR, 2.6) +
    shape('M86,151Q86,145 76,146Q66,148 66,158H88Q90,154 86,151Z', EAR, 2.6) +
    shape(egg(r, 32, 49, 19, 20), FUR, 3.2) +
    soft(egg(r, 33, 51, 11.5, 12.5), EAR) +
    shape(egg(r, 88, 49, 19, 20), FUR, 3.2) +
    soft(egg(r, 87, 51, 11.5, 12.5), EAR) +
    shape(
      'M26,82Q24,54 60,52Q96,54 94,82Q92,100 76,108Q66,118 60,118Q54,118 44,108Q28,100 26,82Z',
      FUR,
      3.2,
    ) +
    soft(
      'M92.500,84Q91,99 75,106.500Q66,116 60,116.500Q55,116.500 48,110Q74,106 92.500,84Z',
      FUR_DARK,
      { opacity: '.7' },
    ) +
    soft('M46,98Q50,90 60,92Q70,90 74,98Q72,110 60,114Q48,110 46,98Z', FUR_LIGHT) +
    oblong(45, 81, 5.4, 7, 0, INK) +
    oblong(75, 81, 5.4, 7, 0, INK) +
    dot(43.4, 78.4, 2.2, '#FFFFFF') +
    dot(73.4, 78.4, 2.2, '#FFFFFF') +
    dot(46.6, 84, 1.1, '#FFFFFF') +
    dot(76.6, 84, 1.1, '#FFFFFF') +
    line('M38,69q5,-4 10,-2M82,69q-5,-4 -10,-2', 2.4) +
    shape('M55,95Q60,91.500 65,95Q63,101 60,101Q57,101 55,95Z', '#FF7FA0', 2) +
    line('M60,101v4M60,105q-4,4 -8,1M60,105q4,4 8,1', 2) +
    line('M40,98l-16,-3M40,102l-15,3M80,98l16,-3M80,102l15,3', 1.7, INK, { opacity: '.6' }) +
    oblong(34, 93, 5, 3, 0, '#FF8FA3').replace('/>', ' opacity=".6"/>') +
    oblong(86, 93, 5, 3, 0, '#FF8FA3').replace('/>', ' opacity=".6"/>') +
    line('M34,65Q42,57 54,56', 3, FUR_LIGHT) +
    shape('M45,132Q43,122 54,119Q68,116 75,124Q79,134 70,139Q54,144 45,132Z', C.cheese, 2.8) +
    soft('M49,136Q60,141 70,137Q77,132 74,126Q70,134 49,136Z', C.cheeseShade) +
    dot(55, 126, 2.4, C.cheeseShade) +
    dot(65, 125, 1.8, C.cheeseShade) +
    shape('M36,122Q46,122 50,129Q49,136 42,135Q35,132 36,122Z', FUR, 2.6) +
    shape('M84,122Q74,122 70,129Q71,136 78,135Q85,132 84,122Z', FUR, 2.6)
  );
};

const butterMan = () => {
  const r = seeded(6917);
  return (
    soft(
      'M4,153Q10,144 30,146Q60,140 92,146Q112,144 117,153Q116,160 100,160H18Q4,160 4,153Z',
      C.butterShade,
    ) +
    line('M4,154Q10,144 30,146M92,146Q112,144 117,153', 3) +
    line('M27,112Q14,106 10,92M10,92l-7,-5M10,92l1,-9', 6) +
    line('M27,112Q14,106 10,92M10,92l-7,-5M10,92l1,-9', 2.6, C.woodMid) +
    shape(
      'M29,104Q22,124 27,136Q22,146 28,150Q38,146 42,152Q52,160 60,151Q72,160 78,151Q86,146 94,150Q100,142 93,134Q98,118 90,104Q76,90 60,90Q42,90 29,104Z',
      C.butter,
      3.2,
    ) +
    soft(
      'M92,136Q97,120 90,106Q90,130 70,140Q50,148 28,139Q24,146 29,148.500Q38,144.500 43,150.500Q52,158 60,149Q72,158 77,149.500Q86,144 93,148Q98,142 92,136Z',
      C.butterShade,
    ) +
    line('M40,108Q46,99 56,97', 4, C.butterLight) +
    dot(60, 114, 3.6, INK) +
    dot(61, 128, 3.6, INK) +
    line('M92,112Q106,112 104,98M104,98l8,-6M104,98l-5,-8', 6) +
    line('M92,112Q106,112 104,98M104,98l8,-6M104,98l-5,-8', 2.6, C.woodMid) +
    ring(104, 104, 7.4, C.cream, 2.4) +
    line('M104,100V104L107,106', 1.8) +
    shape(
      'M30,64Q28,40 60,38Q92,40 90,66Q91,78 86,82Q87,92 80,90Q78,84 72,88Q60,96 46,88Q38,92 36,84Q30,78 30,64Z',
      C.butter,
      3.2,
    ) +
    soft(
      'M88.500,66Q86,82 66,85Q46,86 34,78Q35,83 37.500,82Q39,89 46,86Q60,93.500 72,86Q79,81.500 81,88Q85,89 84.500,81Q89,77 88.500,66Z',
      C.butterShade,
    ) +
    line('M38,58Q42,46 54,43', 4, C.butterLight) +
    oblong(48, 62, 4, 5.4, 0, INK) +
    oblong(73, 62, 4, 5.4, 0, INK) +
    dot(46.8, 60.2, 1.5, '#FFFFFF') +
    dot(71.8, 60.2, 1.5, '#FFFFFF') +
    line('M41,53L52,50M80,53L69,50', 2.6) +
    shape('M58,67L80,72Q82,75 79,76L58,75Q54,71 58,67Z', C.orange, 2.4) +
    line('M64,69l1,3M70,71l1,3', 1.6, C.orangeDark) +
    shape('M50,81Q55,77 61,81Q56,87 50,81Z', INK, 1) +
    shape('M30,88Q60,100 90,88L93,98Q62,111 28,98Z', C.red, 2.8) +
    line('M44,94l-2,9M60,96v10M76,94l2,8', 2.4, C.cream) +
    shape('M72,100L85,97L91,122L80,125Z', C.red, 2.8) +
    line('M77,111l11,-3M79,118l11,-3', 2.4, C.cream) +
    shape('M36,42Q38,33 60,32Q82,33 85,42Q61,49 36,42Z', C.crustLight, 2.8) +
    shape('M44,37Q44,22 61,22Q77,22 78,37Q61,43 44,37Z', C.crustLight, 2.8) +
    soft('M45.500,36.500Q61,41.500 76.500,36.500L76,32Q61,37 46,32Z', C.red) +
    line('M50,29q4,-5 9,-5', 2.4, C.crumb) +
    shape('M95,58q6,9 0,13q-6,-4 0,-13Z', C.butterLight, 2) +
    shape('M23,72q5,8 0,11q-5,-3 0,-11Z', C.butterLight, 2)
  );
};

const master = () => {
  const r = seeded(6947),
    source = fs.readFileSync(path.join(__dirname, '../../../site/bag/bageri.svg'), 'utf8'),
    from = source.indexOf('<g id="bager-idle">'),
    to = source.indexOf('<g id="bager-point"'),
    figure = source
      .slice(from, to)
      .replace('<g id="bager-idle">', '<g transform="translate(10.8 21) scale(.82)">');
  return (
    shoes(
      r,
      [
        [48, 46],
        [72, 74],
      ],
      160,
      C.woodDark,
      114,
    ) + figure
  );
};

const krakost = () => {
  const r = seeded(6949);
  const arm = (d, w = 13) => line(d, w + 6) + line(d, w, C.cheese);
  const suckers = points =>
    points
      .map(([x, y, a = 3]) =>
        dot(x, y, a, C.cheeseLight, { stroke: C.cheeseShade, 'stroke-width': '1.6' }),
      )
      .join('');
  const eyeBall = (x, look) =>
    shape(egg(r, x, 80, 14.5, 17, 0.6), C.white, 3) +
    oblong(x + look, 85, 8.2, 10, 0, INK) +
    dot(x + look - 3, 80.5, 3.4, '#FFFFFF') +
    dot(x + look + 3, 89.5, 1.8, '#FFFFFF') +
    soft(
      `M${x - 13},89Q${x},96 ${x + 13},89Q${x + 9},96.500 ${x},96.500Q${x - 9},96.500 ${x - 13},89Z`,
      C.sky,
    );
  return (
    arm('M30,146Q12,150 12,134Q13,123 22,127', 9) +
    arm('M90,146Q108,150 108,134Q107,123 98,127', 9) +
    shape(
      'M22,146Q12,110 18,76Q22,32 60,29Q98,32 102,76Q108,110 98,146Q92,152 88,142Q82,136 78,146Q76,158 68,152Q64,140 58,142Q52,144 52,154Q46,162 40,150Q38,138 32,144Q28,154 22,146Z',
      C.cheese,
      3.4,
    ) +
    soft(
      'M100,78Q105,110 96,144Q92,147 89.500,140Q83,131 77,142Q75,154 69,150Q65,137 58,139.500Q51,142 50,152Q46,157 42,148Q39,134 31,141Q27,149 24,143Q22,134 21,126Q50,138 78,124Q96,112 100,78Z',
      C.cheeseShade,
    ) +
    line('M26,72Q30,46 48,38', 5, C.cheeseLight) +
    hole(60, 44, 7, 5.6) +
    hole(82, 50, 5) +
    hole(38, 118, 5.4) +
    hole(84, 122, 7) +
    hole(26, 96, 3.4) +
    eyeBall(42, 1.5) +
    eyeBall(78, -1.5) +
    line('M26,62Q36,62 48,54M94,62Q84,62 72,54', 3.8) +
    line('M50,113Q60,103 70,113', 3.4) +
    line('M55,118q5,-3 10,0', 2.2, C.cheeseDeep) +
    shape('M31,98q8,12 0,16q-8,-4 0,-16Z', C.sky, 2.2) +
    line('M29,107q0,3 2,4', 1.6, '#FFFFFF') +
    shape('M90,99q6,9 0,12q-6,-3 0,-12Z', C.sky, 2) +
    suckers([
      [13, 142, 2.2],
      [12, 133, 2],
      [107, 142, 2.2],
      [108, 133, 2],
    ])
  );
};

module.exports = [
  ['moeller', VIEW, miller, false],
  ['mus', VIEW, mouse, false],
  ['smoermand', VIEW, butterMan, false],
  ['skorpe', VIEW, master, false],
  ['krakost', VIEW, krakost, false],
];
