'use strict';
const H = require('./haand.js');
const { C, INK, seeded, box, drawn, shape, soft, line, dot, ring, egg, oblong, turn, faint } = H;

const SIX = 'M42,12Q23,19 18,40M17,41a14,14 0 1 0 28,0a14,14 0 1 0 -28,0';

const six = sign => () =>
  line('M32,1V8', 3.4) +
  ring(32, 5, 3.4, C.cheeseLight, 2) +
  line(SIX, 17) +
  line(SIX, 11.6, '#F7B92E') +
  line('M43,15Q27,21 21,39', 3, '#FFF0A8') +
  line('M42,49Q36,57 26,54', 3, '#D98A1F') +
  line('M22,33Q24,29 29,28', 2.4, '#FFF0A8') +
  line('M54,14l5,-4M57,22h5M8,18l-5,-3', 2.4, C.cheeseShade) +
  sign();

const cheeseSign = () =>
  shape('M37,60H60V44Q46,46 37,60Z', C.cheeseLight, 2.4) +
  dot(54, 53, 2.4, C.cheeseShade) +
  dot(47, 56, 1.6, C.cheeseShade);
const butterSign = () =>
  shape('M38,47H58L61,51V61H41L38,57Z', C.butterLight, 2.4) +
  soft('M42,53H60V60H42Z', C.butterShade) +
  line('M38.500,47.500L41.500,52H60', 1.8);
const bunSign = () =>
  shape('M39,56H60V58Q60,62 56,62H43Q39,62 39,58Z', C.crumb, 2.2) +
  shape('M37,55Q37,43 49.500,43Q62,43 62,55Z', C.crustLight, 2.4) +
  oblong(45, 49, 1.8, 1, 24, C.seed) +
  oblong(53, 48, 1.8, 1, -20, C.seed);

const emptySix = () =>
  line('M32,1V8', 2.6, '#8A7763') +
  ring(32, 5, 3.4, 'none', 2).replace(INK, '#8A7763') +
  line(SIX, 15, '#8A7763', { opacity: '.16' }) +
  line(
    'M46,6Q50,14 44,18Q34,22 29,26Q46,20 51,36Q56,54 38,61Q18,66 11,48Q7,26 26,11Q36,4 46,6ZM31,34a7,7 0 1 0 .1,0Z',
    2.4,
    '#8A7763',
    {
      'stroke-dasharray': '5 4.500',
    },
  );

const bottle = () =>
  turn(
    17,
    60,
    84,
    shape('M50,6H70L69,24H51Z', C.wood, 2.8) +
      line('M55,11l3,2M62,15l3,-2M57,19l2,1', 1.8, C.woodMid) +
      shape('M48,22H72V32H48Z', '#4F9E77', 2.8) +
      shape(
        'M50,32H70V50Q88,58 88,78V142Q88,152 78,152H42Q32,152 32,142V78Q32,58 50,50Z',
        '#8FD8B2',
        3.2,
      ) +
      soft(
        'M75,55Q86.500,62 86.500,78V142Q86.500,150.500 78,150.500H70Q78,146 78,130V78Q78,64 75,55Z',
        '#5FB48C',
      ) +
      shape('M45,74Q60,68 76,74L73,134Q58,140 44,134Z', C.cream, 2.4) +
      shape('M45,74Q42,68 48,66Q62,62 74,67Q80,70 76,74Q60,69 45,74Z', C.trimShade, 2.2) +
      line('M52,86h17M52,94h15M51,102h16', 2.2, INK, { opacity: '.35' }) +
      shape('M48,114Q60,119 74,114V120Q60,125 47,120Z', C.red, 2) +
      dot(60, 119, 5, C.red, { stroke: INK, 'stroke-width': '2' }) +
      line('M39,136V80Q39,68 46,62', 4, '#E4FBEF') +
      line('M55,36V48', 3, '#E4FBEF'),
  ) + line('M8,152q8,-7 16,0t16,0M84,154q8,-7 16,0t14,-1', 3, C.sky);

const letter = () => {
  const r = seeded(7403);
  const sheet = drawn(
    [
      [30, 44],
      [100, 38],
      [200, 42],
      [308, 38],
      [312, 140],
      [306, 260],
      [312, 376],
      [220, 372],
      [120, 378],
      [28, 372],
      [33, 250],
      [27, 140],
    ],
    r,
    40,
    3,
  );
  return (
    `<g transform="translate(6 7)">${soft(sheet, INK)}</g>` +
    shape(sheet, '#FBF1DA', 3.4) +
    soft('M296,46H309Q311,140 306,260L311,372Q300,371 292,371Q300,250 296,46Z', '#EFE0BE') +
    [
      [58, 92, 9],
      [286, 330, 12],
      [64, 338, 7],
    ]
      .map(([x, y, a]) => soft(egg(r, x, y, a * 1.7, a, 2, 12), '#EFDDB5', { opacity: '.7' }))
      .join('') +
    faint('M34,146Q170,152 306,145M33,262Q170,268 304,261', 2, 0.1) +
    shape(
      'M14,40Q12,20 30,18Q170,8 312,17Q328,18 326,34Q324,48 310,50Q170,42 32,52Q16,54 14,40Z',
      '#F6E6C2',
      3.4,
    ) +
    line('M30,40Q22,38 24,30Q28,24 36,28', 2.6) +
    line('M48,27Q170,19 296,27', 3, '#FFFBEF') +
    shape(
      'M16,386Q14,368 32,366Q170,376 310,364Q328,364 326,382Q324,398 308,400Q170,410 32,402Q17,402 16,386Z',
      '#F6E6C2',
      3.4,
    ) +
    line('M310,390Q318,388 316,380Q312,374 304,378', 2.6) +
    line('M46,379Q170,388 292,378', 3, '#FFFBEF') +
    line('M284,56l8,-1M48,358l9,1', 2, INK, { opacity: '.2' }) +
    shape(egg(r, 278, 382, 19, 18, 2, 13), C.red, 3) +
    `<g transform="translate(278 390) scale(.24)">${line('M-46,-24Q-44,-66 0,-66Q44,-66 46,-24ZM-46,-10H46M-40,8H40', 12, C.redDark)}</g>` +
    line('M266,373q4,-6 10,-6', 2.6, '#F08A6E') +
    `<g transform="translate(52 384) rotate(-8)">${line('M-12,0Q0,-10 10,-2Q14,2 10,5Q0,10 -12,0ZM10,1l8,-6v11Z', 2.2, C.sea)}</g>`
  );
};

const photo = () => {
  const seal = (x, y, scale, tone, dark, look) =>
    `<g transform="translate(${x} ${y}) scale(${scale})">` +
    shape('M-30,44Q-34,4 -20,-14Q-10,-28 6,-28Q24,-27 30,-8Q38,12 34,44Z', tone, 3 / scale) +
    soft('M22,-14Q36,8 32.500,42H8Q28,24 22,-14Z', dark) +
    [
      [-20, 20],
      [-10, 32],
      [16, 28],
      [-18, 36],
      [22, 14],
    ]
      .map(([a, b]) => oblong(a, b, 3.4, 2.4, 0, C.iron, 0).replace('/>', ' opacity=".6"/>'))
      .join('') +
    oblong(-7, -8, 4, 5, 0, INK) +
    oblong(15, -8, 4, 5, 0, INK) +
    dot(-8.5 + look, -10, 1.5, '#FFFFFF') +
    dot(13.5 + look, -10, 1.5, '#FFFFFF') +
    shape('M-6,4Q-2,-2 4,0Q10,-2 14,4Q14,12 4,12Q-6,12 -6,4Z', '#E3E7EE', 2) +
    shape('M0,1Q4,-1 8,1Q7,5 4,5Q1,5 0,1Z', INK, 1) +
    line('M4,5v3M-8,5l-10,-2M-8,9l-10,2M16,5l10,-2M16,9l10,2', 1.5) +
    '</g>';
  const r = seeded(7411);
  return (
    turn(
      -2,
      120,
      85,
      soft(box(11, 11, 235, 166, r, 40, 1), INK) +
        shape(box(6, 5, 230, 160, r, 40, 1), C.cream, 3) +
        soft('M17,16H219V132H17Z', '#BFE3F6') +
        soft('M17,58L219,44V132H17Z', C.sea) +
        soft('M17,76L219,64V132H17Z', C.seaDeep) +
        line('M30,70q6,-5 12,0t12,0M168,58q6,-5 12,0t12,0', 2.4, '#E9F7FD') +
        soft('M17,112Q70,84 130,92Q190,92 219,106V132H17Z', C.sand) +
        line('M17,112Q70,84 130,92Q190,92 219,106', 2.6) +
        seal(66, 84, 0.86, C.stone, C.stoneDark, 0) +
        seal(168, 86, 0.8, C.stoneLight, C.stone, 0) +
        seal(118, 82, 1.06, '#7E879A', '#697286', 1) +
        soft('M17,120Q90,112 219,122V132H17Z', C.sandDark) +
        soft('M17,16H46Q48,34 34,44Q24,50 17,48Z', '#E9A9A0') +
        line('M46,16Q48,34 34,44Q24,50 17,48', 2.6) +
        line('M17,16H219V132H17Z', 2.6) +
        turn(
          1,
          118,
          146,
          line('M78,147q6,-7 10,0t10,0 10,-1 10,1 12,-2 10,2 14,-1', 2.4, C.navy) +
            line('M70,152H168', 1.6, C.navy, { opacity: '.35' }),
        ),
    ) +
    turn(
      5,
      120,
      8,
      soft('M96,0H146V17H96Z', C.butter, { opacity: '.9' }) +
        line('M96,0V17M146,0V17', 1.6, INK, { opacity: '.35' }),
    )
  );
};

module.exports = [
  ['seks-ost', '0 0 64 64', six(cheeseSign)],
  ['seks-smor', '0 0 64 64', six(butterSign)],
  ['seks-bolle', '0 0 64 64', six(bunSign)],
  ['seks-tom', '0 0 64 64', emptySix],
  ['flaske', '0 0 120 160', bottle],
  ['brev', '0 0 340 420', letter],
  ['foto-saeler', '0 0 240 170', photo],
];
