'use strict';
const H = require('./haand.js');
const { SEA_HATS, INK, HAT, HATS, SEA, seeded, curve, wobble, oval, drawn, box } = H;
const { shape, soft, line, dot, ring } = H;

const VIEW = '0 -70 140 220';
const domeY = x => 76 - 52 * Math.sqrt(Math.max(0, 1 - ((x - 70) / 58) ** 2));
const brim = (half, lift = 0, count = 8) =>
  Array.from({ length: count + 1 }, (_, i) => {
    const x = 70 - half + (2 * half * i) / count;
    return [x, domeY(x) + 3 - lift];
  });

const captainBack = () => {
  const r = seeded(521);
  const band = [...brim(42, 0, 8).reverse(), ...brim(41, 17, 8)];
  return (
    shape(
      drawn(
        [
          [33, 27],
          [18, 10],
          [13, -3],
          [22, -15],
          [44, -24],
          [70, -27],
          [98, -24],
          [118, -15],
          [127, -3],
          [122, 10],
          [108, 27],
          [90, 14],
          [70, 12],
          [48, 14],
        ],
        r,
        12,
        1,
      ),
      SEA.cloth,
      3.4,
    ) +
    soft('M104,-21Q121,-13 125,-3Q122,8 108,24Q100,17 96,15Q110,4 104,-21Z', SEA.clothDark) +
    line('M70,-25V9M44,-20Q37,-8 40,8M98,-20Q104,-8 100,7', 2.2, SEA.clothDark) +
    line('M22,-5Q30,-14 46,-18', 3.4, '#FFFFFF') +
    dot(70, -25, 4, SEA.navy, { stroke: INK, 'stroke-width': '2.4' }) +
    shape(curve(band), SEA.navy, 3.4) +
    line(curve(brim(38, 5, 8), false), 2, HAT.goldLight, { opacity: '.75' }) +
    line('M64,10l-3,12M70,9v13M76,10l3,12', 2, SEA.navyDark) +
    line('M58,-14q6,4 10,2M77,-12q7,0 11,-4', 1.8, INK, { opacity: '.3' })
  );
};

const diverBack = () => {
  const r = seeded(523);
  const bolt = (x, y, size = 2.7) => ring(x, y, size, SEA.brassLight, 1.8);
  return (
    shape(curve(wobble(oval(70, 72, 64, 60, 30), r, 1)), SEA.brass, 3.6) +
    soft(
      'M126,46Q137,78 117,107Q99,129 70,130Q50,130 34,120Q70,127 96,111Q124,91 126,46Z',
      SEA.brassDark,
    ) +
    line('M16,56Q22,32 42,21', 4.4, SEA.brassLight) +
    line('M70,14V46M24,36Q44,52 52,56M116,36Q96,52 88,56', 2.4, INK, { opacity: '.45' }) +
    ring(70, 70, 25, SEA.brassLight, 3) +
    ring(70, 70, 16, SEA.brass, 2.8) +
    line('M58,82L82,58M70,53V87M53,70H87', 2.2, INK, { opacity: '.4' }) +
    ring(70, 70, 6.4, SEA.brassLight, 2.4) +
    [45, 135, 225, 315]
      .map(a =>
        bolt(70 + 21 * Math.cos((a * Math.PI) / 180), 70 + 21 * Math.sin((a * Math.PI) / 180), 2.2),
      )
      .join('') +
    shape(
      drawn(
        [
          [22, 116],
          [118, 116],
          [128, 138],
          [12, 138],
        ],
        r,
        14,
        0.8,
      ),
      SEA.brass,
      3.4,
    ) +
    soft('M100,118H117L125,136H104Z', SEA.brassDark) +
    [28, 49, 70, 91, 112].map(x => bolt(x, 128, 3)).join('') +
    line('M104,96Q128,102 126,124Q124,140 134,146', 9) +
    line('M104,96Q128,102 126,124Q124,140 134,146', 5, SEA.wingDark) +
    line('M115,102l4,-4M122,110l5,-2M123,120h6M122,131l6,2', 1.8, INK, { opacity: '.5' }) +
    ring(102, 95, 7, SEA.brassLight, 2.8) +
    shape('M58,16L60,2H80L82,16Q70,11 58,16Z', SEA.brass, 3) +
    shape(box(53, -7, 87, 4, r, 9, 0.6), SEA.brassLight, 2.8) +
    line('M61,-5V2M70,-5.500V2M79,-5V2', 1.8, INK, { opacity: '.5' })
  );
};

const gullBack = () => {
  const r = seeded(541);
  return (
    line('M54,27l-3,5M61,28v5M79,28v5M86,27l3,5', 4.6) +
    line('M54,27l-3,5M61,28v5M79,28v5M86,27l3,5', 2, '#FFA9A0') +
    shape(
      drawn(
        [
          [36, 22],
          [32, 4],
          [42, -12],
          [58, -20],
          [82, -20],
          [98, -12],
          [108, 4],
          [104, 22],
          [86, 28],
          [54, 28],
        ],
        r,
        12,
        0.8,
      ),
      SEA.feather,
      3.2,
    ) +
    shape('M70,-10Q40,-20 33,4Q30,22 52,34L70,24Z', SEA.wing, 2.8) +
    shape('M70,-10Q100,-20 107,4Q110,22 88,34L70,24Z', SEA.wing, 2.8) +
    soft('M71.500,0Q90,10 104,6Q107,20 88,32L71.500,23Z', SEA.wingDark) +
    line('M42,0Q48,12 60,18M52,-7Q56,6 66,12M98,0Q92,12 80,18M88,-7Q84,6 74,12', 2, INK, {
      opacity: '.35',
    }) +
    shape('M66,12L88,44Q78,46 60,24Z', SEA.tip, 2.8) +
    shape('M74,12L52,44Q62,46 80,24Z', SEA.tip, 2.8) +
    dot(62, 36, 2, SEA.feather) +
    dot(78, 36, 2, SEA.feather) +
    shape(
      drawn(
        [
          [54, -10],
          [51, -28],
          [58, -42],
          [72, -47],
          [86, -41],
          [91, -27],
          [87, -10],
          [70, -5],
        ],
        r,
        10,
        0.6,
      ),
      SEA.feather,
      3.2,
    ) +
    soft('M56,-9.500Q72,-7 85.500,-11Q90,-20 89,-28Q82,-14 56,-9.500Z', SEA.featherDark) +
    shape('M88,-30Q100,-32 108,-24Q111,-17 105,-14Q99,-19 88,-19Z', HAT.goldLight, 2.6) +
    line('M90,-24.500Q100,-25 106,-19', 1.8) +
    line('M66,-45l-5,-5M72,-47l0,-7', 2.6) +
    line('M78,-35L89,-31', 2.8)
  );
};

const bakerBack = () =>
  HATS.find(hat => hat.id === 'bager').draw() +
  shape('M68,24Q54,14 50,22Q48,32 66,29Z', HAT.toque, 2.6) +
  shape('M72,24Q86,14 90,22Q92,32 74,29Z', HAT.toque, 2.6) +
  shape('M66,28L57,45L66,44L70,31Z', HAT.toque, 2.4) +
  shape('M74,28L83,45L74,44L70,31Z', HAT.toque, 2.4) +
  ring(70, 26.5, 4.4, HAT.toque, 2.4);

module.exports = [
  ...SEA_HATS.map(hat => [`hat-${hat.id}`, VIEW, hat.draw, true]),
  ['hat-bag-kaptajn', VIEW, captainBack, true],
  ['hat-bag-dykker', VIEW, diverBack, true],
  ['hat-bag-maage', VIEW, gullBack, true],
  ['hat-bag-bager', VIEW, bakerBack, true],
];
