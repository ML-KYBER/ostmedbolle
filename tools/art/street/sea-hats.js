import { HAT, brim } from './hats.js';
import { INK } from './paint.js';
import { box, curve, dot, drawn, line, oval, ring, seeded, shape, soft, wobble } from './shapes.js';

export const SEA = {
  oil: '#FFCB3D',
  oilDark: '#E7A524',
  oilLight: '#FFF0B0',
  brass: '#D99A3A',
  brassDark: '#A66A1E',
  brassLight: '#F6D088',
  navy: '#2F3F73',
  navyDark: '#22305A',
  cloth: '#F4E9D2',
  clothDark: '#DCCBA8',
  feather: '#FFFDF7',
  featherDark: '#DFE3EA',
  wing: '#B4BDCC',
  wingDark: '#97A1B6',
  tip: '#3A3340',
};

const hatSydvest = () => {
  const r = seeded(491);
  const strap = 'M17,54Q8,92 34,118Q52,132 70,132Q90,132 108,117Q132,90 122,54';
  const brimLine = drawn(
    [
      [6, 46],
      [22, 30],
      [44, 22],
      [70, 19],
      [98, 22],
      [122, 34],
      [139, 54],
      [134, 62],
      [116, 53],
      [94, 43],
      [70, 40],
      [44, 42],
      [22, 50],
      [9, 56],
    ],
    r,
    12,
    1,
  );
  const treetop = drawn(
    [
      [38, 28],
      [41, 4],
      [52, -14],
      [70, -20],
      [88, -14],
      [99, 4],
      [103, 29],
      [70, 21],
    ],
    r,
    11,
    1,
  );
  return (
    line(strap, 6.4) +
    line(strap, 2.8, SEA.oilDark) +
    shape('M62,126H79L78,138H63Z', SEA.brassLight, 2.4) +
    line('M70,129V135', 2) +
    shape(treetop, SEA.oil, 3.4) +
    soft('M88,-11Q97,2 100,26L86,22Q92,4 88,-11Z', SEA.oilDark) +
    line('M70,-18V20M56,-13Q50,2 50,22M84,-13Q90,2 91,22', 2.2, INK, { opacity: '.4' }) +
    line('M46,8Q49,-4 58,-10', 3.6, SEA.oilLight) +
    ring(70, -20, 3.6, SEA.oilDark, 2.4) +
    shape(brimLine, SEA.oil, 3.4) +
    soft('M124,38Q134,48 136,56L132,59Q116,48 98,42L100,40Q114,41 126,49Z', SEA.oilDark) +
    line('M18,41Q42,27 70,26Q96,26 118,38', 1.8, INK, {
      opacity: '.4',
      'stroke-dasharray': '5 4',
    }) +
    line('M15,46Q24,38 34,34', 3, SEA.oilLight)
  );
};

const hatDykker = () => {
  const r = seeded(499);
  const shell = curve(wobble(oval(70, 72, 64, 60, 30), r, 1));
  const opening = 'M70,42A36,34 0 1 0 70,110A36,34 0 1 0 70,42Z';
  const bolt = (x, y, size = 2.7) => ring(x, y, size, SEA.brassLight, 1.8);
  const around = Array.from({ length: 8 }, (_, i) => {
    const t = (Math.PI * 2 * i) / 8 + Math.PI / 8;
    return bolt(70 + 41 * Math.cos(t), 76 + 39.5 * Math.sin(t));
  }).join('');
  const outer = 'M70,31A47,45 0 1 0 70,121A47,45 0 1 0 70,31Z';
  return (
    `<path d="${shell}${opening}" fill="${SEA.brass}" fill-rule="evenodd"/>` +
    `<path d="M126,46Q138,78 118,108Q100,130 70,131Q50,131 34,121Q70,128 96,112Q124,92 126,46Z" fill="${SEA.brassDark}"/>` +
    `<path d="${outer}${opening}" fill="${SEA.brassLight}" fill-rule="evenodd"/>` +
    `<path d="${outer}" fill="none" stroke="${INK}" stroke-width="3"/>` +
    `<path d="${opening}" fill="none" stroke="${INK}" stroke-width="3.2"/>` +
    `<path d="${shell}" fill="none" stroke="${INK}" stroke-width="3.6"/>` +
    around +
    line('M16,56Q22,32 42,21', 4.4, SEA.brassLight) +
    line('M42,56Q46,51 53,48', 3.4, '#FFFFFF', { opacity: '.85' }) +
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
    shape('M58,16L60,2H80L82,16Q70,11 58,16Z', SEA.brass, 3) +
    shape(box(53, -7, 87, 4, r, 9, 0.6), SEA.brassLight, 2.8) +
    line('M61,-5V2M70,-5.500V2M79,-5V2', 1.8, INK, { opacity: '.5' }) +
    shape('M126,58Q138,56 139,70Q139,84 127,84Z', SEA.brass, 2.8) +
    line('M132,63V79', 2, INK, { opacity: '.5' })
  );
};

const hatKaptajn = () => {
  const r = seeded(503);
  const band = [...brim(42, 0, 8).reverse(), ...brim(41, 17, 8)];
  const puffy = drawn(
    [
      [33, 27],
      [18, 8],
      [15, -6],
      [27, -18],
      [48, -25],
      [74, -28],
      [102, -24],
      [120, -14],
      [128, -1],
      [122, 11],
      [108, 27],
      [90, 14],
      [70, 12],
      [48, 14],
    ],
    r,
    12,
    1,
  );
  return (
    shape(puffy, SEA.cloth, 3.4) +
    soft('M104,-21Q122,-13 126,-1Q124,8 108,24Q100,17 96,15Q110,4 104,-21Z', SEA.clothDark) +
    line('M36,-19Q30,-8 34,8M96,-20Q104,-8 100,7', 2.2, SEA.clothDark) +
    line('M22,-8Q30,-16 46,-20', 3.4, '#FFFFFF') +
    shape(
      drawn(
        [
          [78, -18],
          [94, -15],
          [91, -2],
          [76, -5],
        ],
        r,
        7,
        0.6,
      ),
      '#C9D3E6',
      2.2,
    ) +
    line(
      'M80,-21l-1,5M87,-20l-1,5M96,-12l-5,-1M95,-6l-5,-1M89,1l1,-5M82,0l1,-5M73,-14l5,1M73,-8l5,1',
      1.6,
    ) +
    shape(curve(band), SEA.navy, 3.4) +
    line(curve(brim(38, 5, 8), false), 2, HAT.goldLight, { opacity: '.75' }) +
    shape(
      drawn(
        [
          [30, 38],
          [48, 27],
          [70, 23],
          [92, 27],
          [111, 38],
          [104, 48],
          [88, 44],
          [70, 42],
          [52, 44],
          [36, 48],
        ],
        r,
        9,
        0.8,
      ),
      INK,
      2.6,
    ) +
    line('M41,40Q54,32 70,31', 2.6, '#7C6F8C') +
    line('M97,44l5,-6', 2, '#7C6F8C') +
    shape(curve(oval(70, 9, 13, 12, 14)), HAT.gold, 2.8) +
    line('M61,6Q64,0 70,-0.500', 2, HAT.goldLight) +
    line('M70,3V15M65,6H75M63,11Q65,16 70,16Q75,16 77,11', 2.4)
  );
};

const hatMaage = () => {
  const r = seeded(509);
  return (
    shape('M36,8Q18,8 4,16Q16,26 40,24Z', SEA.tip, 2.8) +
    dot(16, 16, 2, SEA.feather) +
    dot(25, 14, 1.8, SEA.feather) +
    shape(
      drawn(
        [
          [30, 20],
          [30, 4],
          [46, -6],
          [66, -10],
          [82, -14],
          [104, -8],
          [112, 8],
          [104, 24],
          [86, 27],
          [52, 28],
        ],
        r,
        12,
        0.8,
      ),
      SEA.feather,
      3.2,
    ) +
    soft('M40,24Q74,30 100,20Q110,12 109,2Q94,18 40,24Z', SEA.featherDark) +
    shape('M74,-2Q50,-10 32,2Q20,10 12,18Q34,24 56,20Q74,14 74,-2Z', SEA.wing, 2.8) +
    soft('M22,14Q46,18 71,2Q70,13 55,18.500Q34,22 15,17.500Z', SEA.wingDark) +
    line('M34,8Q48,12 62,5', 2, INK, { opacity: '.4' }) +
    line('M44,0Q54,-4 64,-2', 2.6, '#D3DAE4') +
    shape(
      drawn(
        [
          [76, -4],
          [71, -22],
          [76, -40],
          [92, -47],
          [108, -40],
          [112, -24],
          [108, -6],
          [92, 0],
        ],
        r,
        10,
        0.6,
      ),
      SEA.feather,
      3.2,
    ) +
    soft('M77,-5Q92,-3 107,-8Q111,-18 110,-26Q104,-12 77,-5Z', SEA.featherDark) +
    line('M84,-45l-5,-5M90,-47l-1,-7', 2.6) +
    shape(
      'M104,-26Q118,-26 127,-14Q131,-6 124,-1Q121,-7 112,-9Q106,-10 102,-14Z',
      HAT.goldLight,
      2.6,
    ) +
    line('M105,-19Q116,-17 123,-8', 1.8) +
    soft('M118,-9Q124,-7 124,-3Q121,-7 116,-8Z', '#E0501D') +
    ring(97, -26, 5.8, '#FFF0A8', 2.2) +
    dot(99.4, -23.4, 2.7, INK) +
    soft('M90,-27Q91,-34 97,-33.500Q104,-33 104.500,-25Z', SEA.feather) +
    line('M89,-31L105,-24.500', 3) +
    line('M52,27l-3,5M60,28v5M80,28l-2,5M88,27l2,5', 4.6) +
    line('M52,27l-3,5M60,28v5M80,28l-2,5M88,27l2,5', 2, '#FFA9A0')
  );
};

export const SEA_HATS = [
  { id: 'sydvest', draw: hatSydvest },
  { id: 'dykker', draw: hatDykker },
  { id: 'kaptajn', draw: hatKaptajn },
  { id: 'maage', draw: hatMaage },
];
