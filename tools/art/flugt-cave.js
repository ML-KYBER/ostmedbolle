'use strict';
const art = require('./gade.js');

const { INK, CREAM, PAPER, CHEESE, WOOD, BARK, EMBER, FONDUE_HOT, GLOW } = art;
const { num, seeded, curve, wobble, oval, drawn, shape, soft, line, dot, ring } = art;

const CAVE = {
  black: '#0E0B15',
  dark: '#120E1C',
  far: '#17121F',
  farShape: '#1D1728',
  farShape2: '#211A2E',
  mid: '#261E35',
  midEdge: '#352B47',
  roof: '#231C32',
  rock: '#30283F',
  rockTop: '#40354F',
  edge: '#5A4B73',
  iron: '#3A2E4D',
};
const HAZARD = {
  rim: '#A898D0',
  rock: '#45395A',
  top: '#6A5A86',
  body: '#4A3B66',
  wing: '#6A57A0',
};
const RECORD_CLOTH = '#7CC8F2';
const HOT = { lava: '#FF7A3A', deep: '#8A2318', red: '#D63A3A', core: '#FFC9A0' };

const rim = (d, ink) =>
  `<path d="${d}" fill="${HAZARD.rim}" stroke="${HAZARD.rim}" stroke-width="${ink + 7}" stroke-linejoin="round"/>`;
const GOLD = { light: '#FFD27A', cream: '#FFF3D6' };

const wrap = (width, content) =>
  `<g transform="translate(${-width} 0)">${content}</g><g>${content}</g><g transform="translate(${width} 0)">${content}</g>`;

const wave = (width, base, terms) => x =>
  terms.reduce(
    (y, [amp, count, phase = 0]) => y + amp * Math.sin((2 * Math.PI * count * x) / width + phase),
    base,
  );

const sample = (width, fn, step) => {
  const points = [];
  for (let x = -2 * step; x <= width + 2 * step + 0.01; x += step) points.push([x, fn(x)]);
  return points;
};

const path = points => `M${points.map(([x, y]) => `${num(x)},${num(y)}`).join('L')}`;

const vertical = (id, y1, y2, stops) =>
  `<defs><linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="0" y1="${y1}" x2="0" y2="${y2}">${stops
    .map(([at, color]) => `<stop offset="${at}" stop-color="${color}"/>`)
    .join('')}</linearGradient></defs>`;

const horizontal = (id, x1, x2, stops) =>
  `<defs><linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="${x1}" y1="0" x2="${x2}" y2="0">${stops
    .map(([at, color]) => `<stop offset="${at}" stop-color="${color}"/>`)
    .join('')}</linearGradient></defs>`;

const hotCrack = (d, width = 1) =>
  line(d, 14 * width, EMBER, { opacity: '.16' }) +
  line(d, 3.6 * width, INK, { opacity: '.85' }) +
  line(d, 2 * width, EMBER) +
  line(d, 0.8 * width, HOT.core, { opacity: '.9' });

const dimCrack = d =>
  line(d, 10, EMBER, { opacity: '.08' }) +
  line(d, 3, INK, { opacity: '.7' }) +
  line(d, 1.4, EMBER, { opacity: '.55' });

const GROUND_TOP = wave(400, 10, [
  [1.4, 2],
  [0.9, 6],
]);

const groundFill = id =>
  vertical(id, 10, 160, [
    [0, CAVE.rockTop],
    [0.22, CAVE.rock],
    [0.75, CAVE.dark],
    [1, CAVE.dark],
  ]);

const ground = () => {
  const r = seeded(307);
  const top = sample(400, GROUND_TOP, 10);
  const fill = `${path(top)}L${num(top[top.length - 1][0])},170L${num(top[0][0])},170Z`;
  const details =
    dimCrack('M56,16L64,26L62,38L74,46L78,60M62,38L52,48') +
    dimCrack('M262,16L258,28L266,40L262,52L272,62L270,74') +
    line('M110,66Q150,60 190,68M300,104Q340,98 380,106M20,120Q60,114 96,122', 2, INK, {
      opacity: '.22',
    }) +
    shape(curve(wobble(oval(150, 13, 9, 5, 12), r, 0.6)), CAVE.edge, 2.4) +
    shape(curve(wobble(oval(330, 12, 6, 4, 10), r, 0.5)), CAVE.edge, 2.2) +
    shape(curve(wobble(oval(392, 13, 7, 4, 10), r, 0.5)), CAVE.edge, 2.2) +
    dot(200, 40, 2, CAVE.edge) +
    dot(34, 60, 2.4, CAVE.edge) +
    dot(352, 48, 1.8, CAVE.edge);
  return (
    groundFill('g-grund') +
    `<path d="${fill}" fill="url(#g-grund)"/>` +
    wrap(400, details) +
    line(path(top.map(([x, y]) => [x, y + 6])), 5, CAVE.edge, { opacity: '.9' }) +
    line(path(top), 3.6)
  );
};

const edge = () => {
  const lip = [
    [-4, 10],
    [20, 10.4],
    [32, 11.5],
    [40, 16],
    [44, 26],
  ];
  const face = [
    [44, 26],
    [41, 52],
    [45, 80],
    [40, 108],
    [45, 136],
    [42, 170],
  ];
  const outline = curve([...lip, ...face], false);
  return (
    groundFill('g-kant') +
    `<path d="${outline}L-4,170Z" fill="url(#g-kant)"/>` +
    line(
      curve(
        [
          [40, 40],
          [37, 70],
          [41, 100],
          [37, 130],
          [40, 160],
        ],
        false,
      ),
      10,
      EMBER,
      {
        opacity: '.22',
      },
    ) +
    line(
      curve(
        [
          [42, 46],
          [40, 74],
          [43, 104],
          [40, 136],
        ],
        false,
      ),
      2,
      EMBER,
      { opacity: '.7' },
    ) +
    dimCrack('M14,30L22,44L16,58') +
    line(
      curve(
        lip.map(([x, y]) => [x - (x > 30 ? 3 : 0), y + 6]),
        false,
      ),
      5,
      CAVE.edge,
    ) +
    line(outline, 3.6)
  );
};

const FONDUE_STATES = [
  {
    phase: 0,
    bubbles: [
      [46, 4.6, 0],
      [132, 3.4, 0],
      [172, 2.4, 6],
    ],
  },
  {
    phase: Math.PI,
    bubbles: [
      [60, 3, 4],
      [118, 5, 0],
      [160, 2.6, 0],
    ],
  },
];

const fondue = state => {
  const { phase, bubbles } = FONDUE_STATES[state];
  const top = wave(200, 40, [
    [2.4, 2, phase],
    [1.1, 5, phase * 0.5],
  ]);
  const surface = sample(200, top, 8);
  const id = `g-fondue-${state + 1}`;
  const swirl = line(
    'M20,78Q40,70 60,78T100,78M120,112Q140,104 160,112T200,112M-30,132Q-10,124 10,132',
    2.4,
    HOT.deep,
    { opacity: '.55' },
  );
  const pop =
    state === 1
      ? line('M92,30l-4,-8M100,28l0,-9M108,30l4,-8', 2.4, EMBER) + dot(100, 16, 2.4, HOT.core)
      : '';
  return (
    vertical(id, 36, 160, [
      [0, HOT.lava],
      [0.2, FONDUE_HOT],
      [0.65, HOT.deep],
      [1, '#4A120E'],
    ]) +
    `<path d="${path(surface)}L${num(surface[surface.length - 1][0])},170L${num(surface[0][0])},170Z" fill="url(#${id})"/>` +
    wrap(200, swirl + pop) +
    line(path(surface.map(([x, y]) => [x, y + 5])), 3.2, HOT.core, { opacity: '.85' }) +
    line(path(surface), 3.4) +
    wrap(
      200,
      bubbles
        .map(([x, rad, lift]) =>
          ring(x, top(x) - rad * 0.6 - lift, rad, lift ? EMBER : HOT.core, 2.2),
        )
        .join(''),
    )
  );
};

const GEYSER_STAGES = [
  { top: 332, w: 16 },
  { top: 250, w: 23 },
  { top: 140, w: 30 },
  { top: 46, w: 34 },
];

const geyser = stage => {
  const r = seeded(311 + stage);
  const { top, w } = GEYSER_STAGES[stage];
  return (
    shape(curve(wobble(oval(80, 391, 36 + stage * 6, 5, 20), r, 0.8)), FONDUE_HOT, 3) +
    soft(curve(wobble(oval(80, 391, 20 + stage * 4, 3.5, 16), r, 0.5)), GLOW) +
    art.fondueJet(r, 80, 394, top, w) +
    line(`M${54 - stage * 6},388l-8,-6M${106 + stage * 6},388l8,-6`, 2.6, EMBER)
  );
};

const rock = (seed, w, h, outline, cracks, cap) => {
  const r = seeded(seed);
  const base = h - 5;
  return (
    `<ellipse cx="${w / 2}" cy="${base}" rx="${w / 2 - 2}" ry="3" fill="${FONDUE_HOT}" opacity=".45"/>` +
    (body => rim(body, 3.6) + shape(body, HAZARD.rock, 3.6))(drawn(outline, r, 12, 0.8)) +
    soft(drawn(cap, r, 10, 0.6), HAZARD.top, { opacity: '.9' }) +
    cracks.map((d, i) => hotCrack(d, i ? 0.8 : 1)).join('') +
    line(`M${num(w * 0.14)},${num(base - 3)}L${num(w * 0.86)},${num(base - 3)}`, 3, FONDUE_HOT, {
      opacity: '.55',
    })
  );
};

const rocks = [
  {
    name: 'sten-lille',
    w: 0.9,
    h: 0.8,
    ax: 45,
    ay: 75,
    draw: () =>
      rock(
        317,
        90,
        80,
        [
          [8, 76],
          [6, 54],
          [16, 30],
          [36, 14],
          [58, 16],
          [76, 32],
          [84, 56],
          [82, 76],
        ],
        ['M44,20L40,36L50,46L44,62L50,74', 'M50,46L66,52L72,66'],
        [
          [16, 32],
          [36, 17],
          [56, 19],
          [48, 28],
          [26, 38],
        ],
      ),
  },
  {
    name: 'sten-bred',
    w: 1.8,
    h: 0.8,
    ax: 90,
    ay: 75,
    draw: () =>
      rock(
        331,
        180,
        80,
        [
          [8, 76],
          [10, 50],
          [26, 28],
          [52, 18],
          [76, 26],
          [92, 36],
          [112, 20],
          [140, 16],
          [164, 34],
          [174, 58],
          [172, 76],
        ],
        ['M52,24L48,40L60,50L54,66L60,76', 'M132,20L126,36L138,48L132,64', 'M60,50L80,56L90,70'],
        [
          [26, 30],
          [52, 21],
          [72, 28],
          [56, 34],
          [34, 40],
        ],
      ),
  },
  {
    name: 'sten-hoej',
    w: 0.9,
    h: 1.7,
    ax: 45,
    ay: 165,
    draw: () =>
      rock(
        337,
        90,
        170,
        [
          [8, 166],
          [10, 120],
          [14, 74],
          [24, 34],
          [42, 12],
          [62, 22],
          [72, 60],
          [78, 110],
          [82, 166],
        ],
        ['M42,22L36,48L48,66L40,92L50,112L44,140L50,164', 'M48,66L62,78L64,98', 'M40,92L26,104'],
        [
          [16, 76],
          [26, 38],
          [42, 16],
          [40, 36],
          [26, 70],
        ],
      ),
  },
];

const wingPath = (side, tipY) => {
  const cx = 55,
    shoulder = [cx + side * 9, 32],
    tip = [cx + side * 44, tipY],
    root = [cx + side * 10, 47],
    along = t => [tip[0] + (root[0] - tip[0]) * t, tip[1] + (root[1] - tip[1]) * t + 4],
    b1 = along(0.34),
    b2 = along(0.67),
    dip = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 - 7],
    arch = [cx + side * 32, Math.min(32, tipY) - 6 + (tipY > 32 ? 4 : 0)],
    p = ([x, y]) => `${num(x)},${num(y)}`;
  return `M${p(shoulder)}Q${p(arch)} ${p(tip)}Q${p(dip(tip, b1))} ${p(b1)}Q${p(dip(b1, b2))} ${p(b2)}Q${p(dip(b2, root))} ${p(root)}Z`;
};

const batFrame = tipY => {
  const fingers = side => {
    const cx = 55;
    return `M${cx + side * 10},36L${cx + side * 30},${num(40 + (tipY - 32) * 0.45)}M${cx + side * 10},38L${cx + side * 42},${num(38 + (tipY - 32) * 0.75)}`;
  };
  return (
    `<g transform="rotate(-6 55 38)">` +
    rim(wingPath(-1, tipY), 3) +
    rim(wingPath(1, tipY), 3) +
    rim('M44,22L46,8L52,18Z', 2.4) +
    rim('M66,22L64,8L58,18Z', 2.4) +
    rim(curve(oval(55, 42, 12, 15, 16)), 3) +
    rim(curve(oval(55, 26, 12.5, 11, 16)), 3) +
    shape(wingPath(-1, tipY), HAZARD.wing, 3) +
    shape(wingPath(1, tipY), HAZARD.wing, 3) +
    line(fingers(-1) + fingers(1), 1.8, INK, { opacity: '.55' }) +
    shape('M44,22L46,8L52,18Z', HAZARD.body, 2.4) +
    shape('M66,22L64,8L58,18Z', HAZARD.body, 2.4) +
    shape(curve(oval(55, 42, 12, 15, 16)), HAZARD.body, 3) +
    shape(curve(oval(55, 26, 12.5, 11, 16)), HAZARD.body, 3) +
    dot(49, 25, 4.4, FONDUE_HOT) +
    dot(61, 25, 4.4, FONDUE_HOT) +
    dot(47.6, 25, 1.8, GOLD.cream) +
    dot(59.6, 25, 1.8, GOLD.cream) +
    shape('M50,31L52.5,37L55,31Z', CREAM, 1.4) +
    shape('M55,31L57.5,37L60,31Z', CREAM, 1.4) +
    line('M49,50Q55,54 61,50', 1.8, INK, { opacity: '.5' }) +
    `</g>`
  );
};

const bats = [16, 32, 56].map((tipY, i) => ({
  name: `flagermus-${i + 1}`,
  w: 1.1,
  h: 0.7,
  draw: () => batFrame(tipY),
}));

const lantern = () =>
  dot(45, 56, 40, EMBER, { opacity: '.16' }) +
  dot(45, 58, 26, FONDUE_HOT, { opacity: '.22' }) +
  `<circle cx="45" cy="10" r="4" fill="none" stroke="${HAZARD.rim}" stroke-width="8"/>` +
  rim('M30,15L60,15L67,26L23,26Z', 3) +
  rim('M28,26L62,26L62,80L28,80Z', 3) +
  rim('M23,80L67,80L59,90L31,90Z', 3) +
  `<circle cx="45" cy="91" r="3" fill="${HAZARD.rim}" stroke="${HAZARD.rim}" stroke-width="9"/>` +
  `<path d="M28,26L62,26L62,80L28,80Z" fill="${CAVE.dark}"/>` +
  ring(45, 10, 4, 'none', 3) +
  shape('M30,15L60,15L67,26L23,26Z', HAZARD.body, 3) +
  shape('M28,26L62,26L62,80L28,80Z', EMBER, 3, { 'fill-opacity': '.55' }) +
  shape('M45,44Q56,58 51,70Q45,76 39,70Q34,58 45,44Z', FONDUE_HOT, 2.4) +
  soft('M45,54Q51,62 48,69Q45,72 42,69Q39,62 45,54Z', HOT.core) +
  line('M36,26L36,80M45,26L45,40M54,26L54,80', 3, INK) +
  shape('M23,80L67,80L59,90L31,90Z', HAZARD.body, 3) +
  ring(45, 91, 3, HAZARD.body, 2.4) +
  line('M31,30L31,74', 2, HOT.core, { opacity: '.6' });

const dripstone = up => {
  const r = seeded(up ? 347 : 349);
  const taper = [
    [118, 600],
    [116, 660],
    [108, 720],
    [96, 780],
    [82, 840],
    [72, 888],
    [64, 850],
    [50, 790],
    [36, 726],
    [26, 662],
    [22, 600],
  ];
  const tip = curve(wobble(taper, r, 0.6), false);
  const outlinePath = `M22,-10L118,-10L118,600${tip.replace(/^M[^QL]+/, '')}L22,600Z`;
  const id = up ? 'g-drypsten-op' : 'g-drypsten-ned';
  const content =
    horizontal(id, 22, 118, [
      [0, HAZARD.top],
      [0.35, HAZARD.rock],
      [1, CAVE.rock],
    ]) +
    rim(outlinePath, 3.6) +
    `<path d="${outlinePath}" fill="url(#${id})"/>` +
    line('M44,-10L44,640M70,-10L70,700M96,-10L96,660', 2, INK, { opacity: '.22' }) +
    line('M30,-10L30,620', 3, HAZARD.rim, { opacity: '.7' }) +
    line('M30,700Q40,760 60,800', 4, EMBER, { opacity: '.25' }) +
    line('M34,690Q46,770 66,850', 2, EMBER, { opacity: '.8' }) +
    line('M110,700Q100,780 76,860', 2, FONDUE_HOT, { opacity: '.7' }) +
    line(`M22,-10L22,600`, 3.6) +
    line(`M118,-10L118,600`, 3.6) +
    soft('M58,826Q72,838 86,820L72,890Z', FONDUE_HOT) +
    soft('M64,846Q72,852 80,842L72,884Z', HOT.core, { opacity: '.85' }) +
    line(tip, 3.6) +
    (up
      ? ''
      : shape('M70,884Q78,894 70,898Q62,894 70,884Z', FONDUE_HOT, 2) + dot(70, 893, 1.6, HOT.core));
  return up ? `<g transform="matrix(1 0 0 -1 0 900)">${content}</g>` : content;
};

const flag = (cloth, mark) =>
  shape(curve(wobble(oval(24, 163, 18, 4, 14), seeded(353), 0.6)), CAVE.rock, 2.6) +
  line('M24,166L24,12', 7.4) +
  line('M24,166L24,12', 3.8, WOOD) +
  ring(24, 10, 4.4, mark, 2.4) +
  shape('M27,16L84,19L72,38L84,57L27,54Z', cloth, 3) +
  line('M30,48L68,50', 2, BARK, { opacity: '.25' });

const flags = [
  { name: 'flag-rekord', w: 0.9, h: 1.7, ax: 24, ay: 166, draw: () => flag(RECORD_CLOTH, CREAM) },
  { name: 'flag-dag', w: 0.9, h: 1.7, ax: 24, ay: 166, draw: () => flag(PAPER, CHEESE) },
];

const sheetFrames = [
  ...rocks,
  { name: 'grund', w: 4, h: 1.6, ax: 0, ay: 10, tile: true, draw: ground },
  { name: 'kant-v', w: 0.6, h: 1.6, ax: 42, ay: 10, draw: edge },
  {
    name: 'kant-h',
    w: 0.6,
    h: 1.6,
    ax: 18,
    ay: 10,
    draw: () => `<g transform="matrix(-1 0 0 1 60 0)">${edge()}</g>`,
  },
  { name: 'fondue-1', w: 2, h: 1.6, ax: 0, ay: 10, tile: true, draw: () => fondue(0) },
  { name: 'fondue-2', w: 2, h: 1.6, ax: 0, ay: 10, tile: true, draw: () => fondue(1) },
  ...[0, 1, 2, 3].map(i => ({
    name: `gejser-${i + 1}`,
    w: 1.6,
    h: 4,
    ax: 80,
    ay: 392,
    draw: () => geyser(i),
  })),
  ...bats,
  { name: 'lanterne', w: 0.9, h: 1, ax: 45, ay: 3, draw: lantern },
  { name: 'drypsten-ned', w: 1.4, h: 9, ax: 70, ay: 0, draw: () => dripstone(false) },
  { name: 'drypsten-op', w: 1.4, h: 9, ax: 70, ay: 900, draw: () => dripstone(true) },
  ...flags,
];

module.exports = { CAVE, HOT, GOLD, wrap, wave, sample, path, vertical, sheetFrames };
