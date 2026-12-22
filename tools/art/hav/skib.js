'use strict';
const H = require('./haand.js');
const { C, INK, seeded, box, drawn, shape, soft, line, dot, ring } = H;
const { rect, faint, tint, nail, oblong, egg, rod, word } = H;

const hull = r => {
  const outline = drawn(
    [
      [6, 210],
      [92, 226],
      [250, 236],
      [470, 238],
      [632, 230],
      [626, 300],
      [604, 382],
      [70, 382],
      [36, 300],
    ],
    r,
    36,
    1,
  );
  const plates = 'M150,262V376M262,266V378M374,268V378M486,268V378M574,264V376';
  return (
    shape(outline, C.plum, 3.4) +
    tint('M44,322Q320,334 621,320L606,379H71Z', C.plumDark, 1) +
    soft('M16,234Q120,254 260,258T629,250L627,268Q440,280 260,277Q120,274 23,254Z', C.orange) +
    line('M16,234Q120,254 260,258T629,250M23,254Q120,274 260,277Q440,280 627,268', 2.4) +
    soft('M62,362Q320,370 611,360L605,380H70Z', C.red) +
    line('M62,362Q320,370 611,360', 2.2) +
    faint(plates, 1.8, 0.35) +
    [180, 292, 404, 516].map(x => [0, 1, 2].map(k => nail(x + k * 14, 352)).join('')).join('') +
    `<path d="${outline}" fill="none" stroke="${INK}" stroke-width="3.4"/>` +
    [470, 516, 562]
      .map(
        x =>
          ring(x, 304, 12, C.trim, 2.8) +
          ring(x, 304, 7.6, 'var(--rude, #CFEAFA)', 2) +
          line(`M${x - 4},302q1,-3 4,-4`, 1.6, '#FFFFFF'),
      )
      .join('') +
    word('Smørrebrød', 286, 308, 262, 54, C.cream) +
    dot(86, 286, 6, C.plumDark, { stroke: INK, 'stroke-width': '2.4' }) +
    rod('M86,288V318', 3, C.stone) +
    line('M86,318V338M72,326Q74,342 86,342Q98,342 100,326M80,320H92', 7) +
    line('M86,318V338M72,326Q74,342 86,342Q98,342 100,326M80,320H92', 2.6, C.stone) +
    line('M590,300q3,24 -2,44', 2.6, C.crustShade, { opacity: '.7' })
  );
};

const cabin = r =>
  shape(box(214, 150, 496, 240, r, 34, 1), C.trim, 3.4) +
  soft('M470,152H494V237H470Z', C.trimShade) +
  soft('M216,152H494V160H216Z', C.trimShade) +
  shape(box(206, 142, 504, 153, r, 34, 0.8), C.woodMid, 3) +
  [242, 288, 334, 380, 426]
    .map(
      (x, i) =>
        ring(x, 192, 17, C.crustLight, 2.8) +
        ring(x, 192, 11.5, 'var(--rude, #CFEAFA)', 2.4) +
        (i === 3
          ? soft(
              `M${x - 9.5},198Q${x - 9},186 ${x},186Q${x + 9},186 ${x + 9.5},198Q${x},204 ${x - 9.5},198Z`,
              C.crustLight,
            ) +
            line(`M${x - 9.5},198Q${x - 9},186 ${x},186Q${x + 9},186 ${x + 9.5},198`, 1.8) +
            dot(x - 3.6, 195, 1.7, INK) +
            dot(x + 3.6, 195, 1.7, INK)
          : line(`M${x - 6},${189}q2,-5 6,-6`, 2, '#FFFFFF')),
    )
    .join('') +
  shape('M452,238V176Q452,168 464,168Q476,168 476,176V238Z', C.woodDark, 2.8) +
  ring(464, 186, 5, 'var(--rude, #CFEAFA)', 2) +
  dot(471, 210, 2, C.cheese) +
  shape(box(262, 90, 424, 143, r, 30, 1), C.trim, 3.4) +
  soft('M402,92H422V141H402Z', C.trimShade) +
  shape(box(252, 82, 434, 93, r, 30, 0.8), C.plum, 3) +
  [276, 308, 340, 372]
    .map(
      x =>
        shape(box(x, 102, x + 26, 124, r, 12, 0.6), 'var(--rude, #CFEAFA)', 2.6) +
        line(`M${x + 5},117l9,-10`, 2, '#FFFFFF'),
    )
    .join('') +
  faint('M266,133H398', 2, 0.3) +
  line('M434,142V120M456,142V120M480,142V120M500,142V120M434,120H502M434,131H502', 2.6);

const funnel = r =>
  shape(
    drawn(
      [
        [322, 14],
        [388, 14],
        [386, 84],
        [324, 84],
      ],
      r,
      20,
      0.8,
    ),
    C.orange,
    3.4,
  ) +
  soft('M324,32H386.500V62H325Z', C.cream) +
  line('M323.500,32H387M324.500,62H386', 2.4) +
  tint('M370,16H386L384.500,82H370Z', INK, 0.16) +
  shape(box(316, 6, 394, 17, r, 20, 0.8), C.plumDark, 3) +
  ring(355, 47, 17, C.cheese, 2.8) +
  `<g transform="translate(355 57) scale(.3)">${H.bun(r, 0, 0, 84, 'smile')}</g>` +
  rod('M404,84V54Q404,42 416,42', 9, C.stone) +
  ring(418, 42, 8.4, C.orangeDark, 2.6);

const sandwich = r =>
  shape(
    drawn(
      [
        [118, 230],
        [116, 212],
        [200, 214],
        [202, 236],
      ],
      r,
      16,
      0.8,
    ),
    C.rye,
    3,
  ) +
  [
    [128, 220],
    [142, 226],
    [158, 221],
    [172, 228],
    [188, 222],
  ]
    .map(([x, y]) => oblong(x, y, 2.6, 1.5, 20, C.crumb))
    .join('') +
  soft(rect(117, 207, 201, 214), C.butter) +
  line('M116,207H201M116,214H201', 2.2) +
  shape(
    'M112,208Q116,196 126,203Q134,192 144,201Q154,192 164,201Q174,192 184,201Q196,194 206,207Q196,212 186,207Q174,213 164,207Q152,213 142,207Q126,213 112,208Z',
    C.leaf,
    2.4,
  ) +
  shape(egg(r, 142, 194, 16, 9), C.white, 2.4) +
  shape(egg(r, 142, 193, 8, 5), C.cheese, 1.8) +
  shape(
    'M164,202Q158,184 174,180Q190,180 190,194Q188,202 180,199Q184,191 176,190Q170,192 174,202Z',
    '#FF9A7A',
    2.4,
  ) +
  line('M168,190l6,2M175,182l1,8M185,185l-5,5', 1.6, C.orangeDark) +
  line('M108,232Q150,150 208,236', 2.6) +
  line('M124,205Q158,176 196,216', 2, INK, { opacity: '.5' });

const flagLine = () => {
  const spots = [
      [112, 96],
      [138, 107],
      [164, 116],
      [190, 124],
      [216, 131],
    ],
    tones = [C.cheese, C.sky, C.orange, C.cream, C.leaf];
  return (
    line('M94,88Q180,126 256,136', 2.4) +
    spots.map(([x, y], i) => shape(`M${x},${y}l17,6l-12,17Z`, tones[i], 2.2)).join('')
  );
};

const mast = () =>
  rod('M92,228V72', 5, C.woodDark) +
  line('M92,84L30,214M92,84L44,216', 2.4) +
  rod('M94,196L198,146', 4, C.wood) +
  line('M92,92L196,146M196,148V172', 2.2) +
  shape('M190,172h12l-2,9q-4,4 -8,0Z', C.iron, 2) +
  shape('M95,70L136,80L95,94Z', C.cheese, 2.8) +
  dot(108, 82, 3, C.cheeseShade) +
  dot(92, 68, 4.6, C.orange, { stroke: INK, 'stroke-width': '2.4' });

const stern = () =>
  line(
    'M504,238V208M530,238V206M556,237V205M582,236V204M606,235V203M504,208Q560,206 624,201M504,222Q560,220 624,216',
    2.6,
  ) +
  rod('M616,232L634,166', 3.4, C.wood) +
  shape('M632,170Q612,162 592,170L598,180L586,190Q606,186 626,194Z', C.red, 2.6) +
  soft('M617,166.500l5,.8l-6,25l-5,-1.200ZM595,177l34,4.500l-1,4.500l-37,-4.500Z', C.white) +
  shape('M440,166Q446,176 462,177H514Q528,174 530,162Q486,174 440,166Z', C.crust, 2.8) +
  line('M444,168Q486,177 526,166', 3, C.crustLight) +
  line('M452,166Q450,150 458,146M518,165Q522,150 514,146', 3);

const bowRail = () =>
  line('M14,212V188M34,216V190M58,220V194M80,223V198M14,188L84,199M14,200L84,211', 2.6);

const ship = () => {
  const r = seeded(6203);
  return mast() + flagLine() + funnel(r) + cabin(r) + stern() + sandwich(r) + bowRail() + hull(r);
};

const smoke = () => {
  const r = seeded(6217);
  return (
    soft(H.egg(r, 44, 112, 13, 11, 2.4, 11), '#FFFFFF', { opacity: '.95' }) +
    soft(H.egg(r, 54, 82, 20, 16, 2.4, 11), '#FFFFFF', { opacity: '.85' }) +
    soft(H.egg(r, 42, 48, 25, 19, 2.4, 11), '#FFFFFF', { opacity: '.68' }) +
    soft(H.egg(r, 66, 20, 21, 15, 2.4, 11), '#FFFFFF', { opacity: '.46' }) +
    line('M44,86q6,-9 16,-7M26,50q5,-12 19,-12M54,19q5,-7 14,-7', 3, '#D5E3EE', { opacity: '.8' })
  );
};

module.exports = [
  ['skib', '0 0 640 384', ship, true],
  ['skib-roeg', '0 0 96 126', smoke, true],
];
