'use strict';
const H = require('./haand.js');
const { C, INK, seeded, box, shape, soft, line, dot, ring, bun } = H;
const { faint, oblong, closedEyes, shoes, turn, move } = H;

const VIEW = '0 0 120 160',
  AGED = [
    ['#F0AE55', '#DF9A48'],
    ['#FFE0A6', '#F2C583'],
    ['#E0AA72', '#CF9660'],
  ];

const oldBun = (r, mood) =>
  AGED.reduce((art, [from, to]) => art.split(from).join(to), bun(r, 60, 118, 78, mood));

const cap = (r, tilt = -4) =>
  turn(
    tilt,
    60,
    56,
    move(
      0,
      -6,
      shape('M20,57Q14,38 34,31Q60,21 88,31Q106,38 101,57Q80,48 60,48Q40,48 20,57Z', C.cream, 3.2) +
        soft('M88,33Q104,39 99.500,54.500L88,50.500Q93,42 88,33Z', C.trimShade) +
        line('M28,43Q34,35 46,33', 2.8, '#FFFFFF') +
        faint('M42,31q-4,8 -3,15M80,30q4,8 3,16', 1.8, 0.22) +
        shape(
          'M22,56Q40,46.500 60,46.500Q80,46.500 99,56L96,68Q78,59 60,59Q42,59 25,68Z',
          C.navy,
          3.2,
        ) +
        line('M27,63Q43,54.500 60,54.500Q77,54.500 94,63', 1.8, C.cheese) +
        shape(
          'M27,67Q44,58.500 60,58.500Q78,58.500 95,67Q92,75 78,72Q60,68.500 42,72.500Q30,75 27,67Z',
          INK,
          2,
        ) +
        line('M36,67.500Q48,63.500 60,63.500', 2, '#7C6F8C') +
        ring(60, 48, 8, C.cheese, 2.4) +
        line('M60,43.500V52M56,45.500H64M55.500,49.500Q57,53 60,53Q63,53 64.500,49.500', 1.8),
    ),
  );

const BEARD =
  'M23,84Q31,90 38,87Q46,83 54,86Q60,89 66,86Q74,83 82,87Q89,90 97,84Q101,96 94,104Q95,113 85,114Q80,123 71,119Q63,128 55,121Q45,125 39,116Q29,117 27,107Q18,99 23,84Z';
const beard = r =>
  move(0, 3, shape(BEARD, C.white, 3)) +
  soft(
    'M94,100Q93,111 84,112.500Q79,121 71,117.500Q63,126 55.500,119.500Q46,123 40.500,115Q32,115.500 29,109Q42,113 52,108Q62,114 72,107Q84,108 94,100Z',
    '#E6DDD3',
  ) +
  line('M35,97q3,6 1,10M49,101q1,7 -2,11M63,104q1,6 -1,11M78,100q0,7 4,9', 2, '#CFC4BB') +
  move(
    0,
    7,
    shape(
      'M60,84Q52,78 44,82Q38,85 34,92Q43,90 49,92Q56,93 60,88Q64,93 71,92Q77,90 86,92Q82,85 76,82Q68,78 60,84Z',
      C.white,
      2.4,
    ),
  );

const brows = (lift = 0) =>
  shape(
    `M38,${76 - lift}Q41,${71 - lift} 53,${74 - lift}Q46,${74.5 - lift} 38,${76 - lift}Z`,
    C.white,
    1.6,
  ) +
  shape(
    `M67,${74 - lift}Q79,${71 - lift} 82,${76 - lift}Q74,${74.5 - lift} 67,${74 - lift}Z`,
    C.white,
    1.6,
  );

const pipeArt = () =>
  line('M71,94Q80,99 88,97', 5.4) +
  line('M71,94Q80,99 88,97', 2.2, C.woodDark) +
  shape('M84,86H101L99,100Q92,106 86,100Z', C.woodMid, 2.6) +
  soft('M95,88H99.500L98,99Q95,102 93,102Z', C.woodDark) +
  line('M83.500,87H101.500', 3.4);

const pipe = () => move(1, 5, pipeArt());

const legs = r =>
  shoes(
    r,
    [
      [48, 46],
      [72, 74],
    ],
    160,
    C.navy,
  );
const sleeve = d => line(d, 9.4) + line(d, 5.4, C.navy);
const cuff = (x, y) => dot(x, y, 5.4, '#CF9660', { stroke: INK, 'stroke-width': '2.2' });

const body = (r, mood, art = x => x) => legs(r) + art(oldBun(r, mood));

const idle = () => {
  const r = seeded(6701);
  return (
    body(r, 'smile') +
    beard(r) +
    pipe() +
    brows() +
    cap(r) +
    sleeve('M22,102Q9,106 17,117') +
    cuff(20, 118) +
    sleeve('M98,102Q111,106 103,117') +
    cuff(100, 118)
  );
};

const pointing = () => {
  const r = seeded(6703);
  return (
    body(r, 'smile') +
    beard(r) +
    pipe() +
    brows(2) +
    cap(r, -8) +
    sleeve('M22,102Q9,106 17,117') +
    cuff(20, 118) +
    sleeve('M96,104Q108,96 105,80') +
    line('M106,71L113,60', 6.4) +
    line('M106,71L113,60', 2.8, '#CF9660') +
    cuff(105, 73) +
    line('M101,77q4,3 8,0', 1.6, INK, { opacity: '.5' })
  );
};

const canPhone = () => {
  const r = seeded(6709);
  return (
    body(r, 'look') +
    beard(r) +
    brows(2) +
    cap(r, -7) +
    sleeve('M22,102Q9,106 17,117') +
    cuff(20, 118) +
    sleeve('M97,106Q113,107 109,91') +
    line('M111,80Q117,86 122,72', 2.8) +
    line('M111,80Q117,86 122,72', 0.9, C.rope) +
    turn(
      14,
      99,
      79,
      shape(box(89, 67, 109, 92, r, 14, 0.6), C.stone, 2.8) +
        shape(box(89, 73, 109, 86, r, 14, 0.4), C.orange, 2) +
        oblong(99, 79.5, 4.4, 3, 0, C.cream) +
        line('M92,70h13M92,89h13', 1.6, C.stoneLight),
    ) +
    cuff(108, 89) +
    line('M103,87.500q4,-2 7,0', 1.6, INK, { opacity: '.5' })
  );
};

const moved = () => {
  const r = seeded(6719);
  return (
    body(r, 'smile', closedEyes) +
    beard(r) +
    shape('M36,77Q41,69 53,67Q48,74 36,77Z', C.white, 1.6) +
    shape('M84,77Q79,69 67,67Q72,74 84,77Z', C.white, 1.6) +
    cap(r, 3) +
    shape('M41,86q6,8 0,11q-6,-3 0,-11Z', C.sky, 1.8) +
    sleeve('M22,102Q9,106 17,117') +
    cuff(20, 118) +
    sleeve('M97,108Q113,106 102,90') +
    shape(
      'M68,79Q74,72 84,76Q94,72 100,80Q96,86 102,94Q104,104 94,102Q88,108 82,100Q74,98 78,90Q68,88 68,79Z',
      C.cream,
      2.6,
    ) +
    [
      [78, 82],
      [89, 81],
      [85, 91],
      [94, 94],
    ]
      .map(([x, y]) => dot(x, y, 2, C.orange))
      .join('') +
    cuff(97, 88) +
    line('M92,86q3,-3 7,-2', 1.6, INK, { opacity: '.5' })
  );
};

module.exports = [
  ['kaptajn', VIEW, idle, false],
  ['kaptajn-peger', VIEW, pointing, false],
  ['kaptajn-daase', VIEW, canPhone, false],
  ['kaptajn-roert', VIEW, moved, false],
];
