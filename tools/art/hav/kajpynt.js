'use strict';
const H = require('./haand.js');
const { C, INK, num, seeded, box, drawn, shape, soft, line, dot } = H;
const { faint, nail, oblong, egg, rod, turn } = H;

const lamp = () => {
  const r = seeded(6337);
  return (
    shape(box(30, 240, 60, 258, r, 12, 0.8), C.stone, 3) +
    rod('M45,238V72', 6.4, C.navy) +
    line('M43,230V84', 2, '#6377B0') +
    shape(
      drawn(
        [
          [34, 242],
          [38, 214],
          [52, 214],
          [56, 242],
        ],
        r,
        12,
        0.6,
      ),
      C.navy,
      3,
    ) +
    shape(box(37, 148, 53, 156, r, 9, 0.4), C.navy, 2.6) +
    turn(
      8,
      45,
      172,
      shape(egg(r, 45, 176, 13, 13, 0.5), C.crust, 2.8) +
        shape(egg(r, 45, 176, 5, 5, 0.3), C.navyDark, 2.2) +
        line('M36,172q3,-6 8,-7', 2.2, C.crustLight),
    ) +
    shape('M29,71Q31,62 45,62Q59,62 61,71Z', C.navy, 2.8) +
    shape(
      drawn(
        [
          [24, 24],
          [66, 24],
          [60, 63],
          [30, 63],
        ],
        r,
        14,
        0.7,
      ),
      'var(--lygte-rude, #FFF6E2)',
      3.2,
    ) +
    `<g class="lys"><path d="M45,-24Q104,-18 104,44Q98,106 45,108Q-8,104 -14,44Q-10,-20 45,-24Z" fill="#FFD27A" opacity=".18"/><path d="M45,2Q82,6 82,44Q80,82 45,84Q10,82 8,44Q10,6 45,2Z" fill="#FFE27F" opacity=".34"/>${soft('M26.500,25.500H63.500L58.500,61.500H31.500Z', '#FFE27F')}${soft('M45,33Q54,44 50,53Q45,58 40,53Q36,44 45,33Z', '#FFFDF7')}</g>` +
    line('M45,24V62M27,43H63', 2.2, INK, { opacity: '.6' }) +
    line('M24.500,24.500H65.500L60,62.500H30Z', 3.2) +
    shape(
      drawn(
        [
          [16, 25],
          [74, 25],
          [56, 8],
          [34, 8],
        ],
        r,
        13,
        0.7,
      ),
      C.navy,
      3,
    ) +
    line('M30,16L36,11', 2.4, '#6377B0') +
    shape('M40,8Q38,0 45,-4Q52,0 50,8Z', C.cheese, 2.4)
  );
};

const bench = () => {
  const r = seeded(6343),
    slat = (y, h, tone) =>
      shape(box(6, y, 164, y + h, r, 30, 1.2), tone, 3) +
      faint(`M22,${y + h / 2}q22,-3 40,0M96,${y + h / 2 + 1}q22,-3 44,0`, 1.6, 0.3) +
      nail(16, y + h / 2) +
      nail(154, y + h / 2);
  return (
    line('M22,104L26,14M148,104L144,14M34,104L38,70M136,104L132,70', 7) +
    slat(12, 13, C.wood) +
    slat(32, 13, C.woodLight) +
    shape(box(0, 62, 170, 76, r, 30, 1.2), C.wood, 3.2) +
    soft('M3,71H167V74.500H3Z', C.woodMid) +
    faint('M20,67q30,-3 56,0', 1.6, 0.3) +
    shape('M108,63Q106,50 116,48L150,46Q160,47 158,62Z', C.sky, 2.8) +
    line('M108,57L158,54', 3.4, C.cream) +
    shape(box(46, 24, 66, 62, r, 14, 0.6), C.red, 2.8) +
    soft('M60,27H64.500V60H60Z', C.redDark) +
    line('M46,40H66M46,46H66', 2.2, C.cream) +
    shape(box(48, 13, 64, 25, r, 9, 0.5), C.stone, 2.6) +
    line('M51,17v4', 2, '#FFFFFF') +
    shape('M76,48H92L90,62H78Z', C.cream, 2.6) +
    line('M92,51q7,0 5,6q-2,3 -6,2', 2.4) +
    soft('M78,49.500H90L89.700,52H78.300Z', C.woodDark) +
    line('M81,42q-4,-5 0,-9t0,-9M88,43q-4,-5 0,-9', 2.4, '#FFFFFF', { opacity: '.9' }) +
    shape('M14,62Q15,52 26,52Q38,52 39,62Z', C.crustLight, 2.4) +
    soft('M16,61q5,3 9,0t12,0v2h-21Z', C.cheese) +
    oblong(23, 56, 1.8, 1, 20, C.seed) +
    oblong(30, 57, 1.8, 1, -20, C.seed)
  );
};

const bunting = () => {
  const r = seeded(6353),
    pole = x =>
      rod(`M${x},220V16`, 5, C.cream) +
      Array.from({ length: 7 }, (_, i) =>
        line(`M${x - 2.4},${36 + i * 28}l4.800,-9`, 5, C.orange),
      ).join('') +
      dot(x, 12, 6.4, C.cheese, { stroke: INK, 'stroke-width': '2.6' }) +
      shape(box(x - 12, 208, x + 12, 220, r, 10, 0.6), C.stone, 2.8),
    dip = t => [16 + 388 * t, 26 + Math.sin(t * Math.PI) * 62],
    tones = [C.orange, C.cream, C.sky, C.cheese, '#FF9AC8', C.leaf];
  const rope = 'M' + Array.from({ length: 21 }, (_, i) => dip(i / 20).map(num)).join('L');
  const flags = Array.from({ length: 13 }, (_, i) => {
    const t = (i + 0.72) / 13.4,
      [x1, y1] = dip(t - 0.029),
      [x2, y2] = dip(t + 0.029),
      sway = (r() - 0.5) * 6,
      tone = tones[i % tones.length],
      tip = [(x1 + x2) / 2 + sway - (y2 - y1) * 0.8, (y1 + y2) / 2 + 30];
    const mark =
      i % 4 === 3
        ? dot((x1 + x2) / 2 + sway * 0.3, (y1 + y2) / 2 + 9, 3, C.cheeseShade)
        : line(
            `M${num((x1 * 3 + x2) / 4 + 1)},${num(y1 + 9)}L${num((x1 + x2 * 3) / 4 - 1)},${num(y2 + 9)}`,
            2,
            '#FFFFFF',
            { opacity: '.65' },
          );
    return shape(`M${num(x1)},${num(y1)}L${num(x2)},${num(y2)}L${tip.map(num)}Z`, tone, 2.6) + mark;
  }).join('');
  return pole(14) + pole(406) + flags + line(rope, 3);
};

module.exports = [
  ['lygter-1', '0 -6 90 266', lamp, true],
  ['baenk-hav', '-2 8 174 97', bench, true],
  ['flag', '0 0 420 221', bunting, true],
];
