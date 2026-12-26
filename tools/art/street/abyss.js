import { piece } from './host.js';
import { CREAM, INK } from './paint.js';
import { EMBER, GLOW, bat, deadTree, ember, glowLine } from './shadowland.js';
import { box, curve, drawn, line, num, ring, seeded, shape, soft, wobble } from './shapes.js';
import { blob } from './townsfolk.js';

export const ABYSS_ROCK = '#30283F';
export const ABYSS_DEEP = '#221B31';
export const ABYSS_STONE = '#4A3D5C';
export const ABYSS_EDGE = '#5A4B73';
export const FONDUE_HOT = '#F2552C';

const ABYSS_FAR = '#1C1629';
const ABYSS_HOLE = '#120E1C';

const stalagmite = (random, x, base, w, h, color = ABYSS_DEEP) =>
  shape(
    drawn(
      [
        [x - w / 2, base],
        [x - w * 0.32, base - h * 0.42],
        [x - w * 0.1, base - h * 0.86],
        [x + w * 0.04, base - h],
        [x + w * 0.16, base - h * 0.84],
        [x + w * 0.34, base - h * 0.4],
        [x + w / 2, base],
      ],
      random,
      10,
      1,
    ),
    color,
    3,
  ) +
  line(
    `M${num(x - w * 0.18)},${num(base - 6)}L${num(x - w * 0.04)},${num(base - h * 0.78)}`,
    2,
    ABYSS_EDGE,
    { opacity: '.8' },
  );

const brokenPaving = random =>
  [
    [4, 341, 44, -2],
    [52, 340, 38, 3],
    [96, 342, 32, -6],
    [136, 346, 22, 10],
    [176, 349, 16, -18],
    [204, 352, 10, 24],
  ]
    .map(([x, y, w, tilt]) =>
      shape(
        drawn(
          [
            [x, y],
            [x + w, y],
            [x + w - 1, y + 11],
            [x + 1, y + 11],
          ],
          random,
          10,
          0.8,
        ),
        ABYSS_EDGE,
        2.6,
        { transform: `rotate(${tilt} ${x + w / 2} ${y + 6})` },
      ),
    )
    .join('');

const ABYSS_CRACKS = [
  'M104,358L116,366L122,378L138,384L144,398L162,406M122,378L110,392L114,404',
  'M290,354L302,362L306,374L322,380L328,392',
  'M470,350L476,362L470,374L486,382L490,396L506,404M486,382L500,378',
  'M596,358L610,366L612,378L630,386',
  'M738,348L746,360L742,372L758,380L762,394L780,402M758,380L770,372',
  'M868,354L878,364L876,376L892,384',
];

export const fondueJet = (random, cx, base, top, w) => {
  const h = base - top;
  const side = s =>
    Array.from({ length: 6 }, (_, i) => {
      const t = i / 6;
      const sway = Math.sin(t * Math.PI * 2 + 0.6) * w * 0.1;
      return [cx + s * w * (0.42 + 0.3 * t) + sway, base - (h - w * 0.35) * t];
    });
  const crownPoints = [
    [-1.55, 1.0],
    [-1.8, 0.45],
    [-1.4, -0.1],
    [-0.75, -0.45],
    [0, -0.6],
    [0.75, -0.45],
    [1.4, -0.1],
    [1.8, 0.45],
    [1.55, 1.0],
    [1.0, 0.5],
  ].map(([dx, dy]) => [cx + dx * w, top + dy * w]);
  const outline = [
    ...side(-1),
    [cx - 1.0 * w, top + 0.5 * w],
    ...crownPoints,
    ...side(1).reverse(),
  ];
  const inner = outline.map(([x, y]) => [cx + (x - cx) * 0.62, y + (base - y) * 0.02 + w * 0.12]);
  const core = outline.map(([x, y]) => [cx + (x - cx) * 0.28, y + (base - y) * 0.02 + w * 0.26]);
  return (
    shape(curve(wobble(outline, random, w * 0.04)), FONDUE_HOT, 3.4) +
    soft(curve(wobble(inner, random, w * 0.03)), EMBER) +
    soft(curve(core), GLOW) +
    line(
      `M${num(cx - w * 0.2)},${num(base - 10)}Q${num(cx - w * 0.3)},${num(top + h * 0.5)} ${num(cx - w * 0.16)},${num(top + w * 0.3)}`,
      3,
      CREAM,
      { opacity: '.75' },
    ) +
    ring(cx - w * 1.75, top + w * 1.6, w * 0.17, FONDUE_HOT, 2.4) +
    ring(cx + w * 1.85, top + w * 1.4, w * 0.15, EMBER, 2.4) +
    ring(cx - w * 1.5, top + w * 2.6, w * 0.12, EMBER, 2) +
    ring(cx + w * 1.6, top + w * 2.7, w * 0.12, FONDUE_HOT, 2) +
    ring(cx + w * 0.6, top - w * 1.05, w * 0.13, GLOW, 2.2) +
    ring(cx - w * 0.5, top - w * 0.95, w * 0.1, EMBER, 2)
  );
};

export const abyssScene = () => {
  const r = seeded(251);
  const peaks = [
    [0, 380],
    [0, 330],
    [50, 296],
    [110, 322],
    [190, 262],
    [250, 312],
    [330, 284],
    [410, 326],
    [500, 268],
    [560, 310],
    [640, 252],
    [700, 300],
    [790, 270],
    [870, 316],
    [940, 380],
  ];
  const ground = [
    [0, 420],
    [0, 350],
    [90, 346],
    [200, 354],
    [310, 342],
    [420, 350],
    [540, 340],
    [650, 348],
    [760, 338],
    [870, 348],
    [970, 344],
    [970, 420],
  ];
  const cliff = [
    [916, 420],
    [926, 362],
    [920, 318],
    [938, 280],
    [932, 236],
    [954, 200],
    [950, 160],
    [976, 128],
    [972, 92],
    [1002, 70],
    [1028, 44],
    [1050, 54],
    [1078, 24],
    [1110, 36],
    [1140, 12],
    [1172, 30],
    [1200, 6],
    [1200, 420],
  ];
  const facet = [
    [926, 420],
    [934, 364],
    [928, 320],
    [946, 284],
    [940, 240],
    [962, 206],
    [960, 170],
    [984, 136],
    [996, 160],
    [990, 230],
    [1000, 300],
    [994, 420],
  ];
  const rim = [
    [994, 420],
    [994, 316],
    [1010, 250],
    [1048, 204],
    [1096, 188],
    [1144, 200],
    [1180, 244],
    [1196, 310],
    [1196, 420],
  ];
  const mouth = [
    [1010, 420],
    [1012, 322],
    [1026, 262],
    [1058, 224],
    [1096, 210],
    [1136, 220],
    [1164, 254],
    [1178, 314],
    [1180, 420],
  ];
  const fangs = [
    [1036, 248, 12, 22],
    [1064, 226, 14, 32],
    [1114, 216, 12, 24],
    [1148, 234, 14, 28],
  ];
  return (
    shape(drawn(peaks, r, 26, 1.6), ABYSS_FAR, 3.2) +
    line('M190,262L178,300M500,268L488,306M640,252L628,292M790,270L780,300', 2, ABYSS_DEEP) +
    shape(drawn(ground, r, 26, 1.6), ABYSS_ROCK, 3.4) +
    soft(blob(220, 398, 90, 12, 4, r), ABYSS_DEEP, { opacity: '.55' }) +
    soft(blob(560, 400, 110, 12, 4, r), ABYSS_DEEP, { opacity: '.55' }) +
    soft(blob(840, 396, 70, 10, 4, r), ABYSS_DEEP, { opacity: '.55' }) +
    ABYSS_CRACKS.map(d => line(d, 18, EMBER, { opacity: '.1' })).join('') +
    ABYSS_CRACKS.map(d => line(d, 3.4, INK, { opacity: '.75' })).join('') +
    ABYSS_CRACKS.map(d => line(d, 1.6, EMBER, { opacity: '.8' })).join('') +
    piece('revner', ABYSS_CRACKS.map(d => glowLine(d, 2.2)).join('')) +
    brokenPaving(r) +
    deadTree(r, 262, 352, 150, 12) +
    deadTree(r, 690, 346, 104, -10) +
    stalagmite(r, 404, 352, 30, 70) +
    stalagmite(r, 432, 350, 20, 40) +
    stalagmite(r, 806, 344, 26, 58) +
    stalagmite(r, 850, 348, 36, 96) +
    shape(box(540, 330, 566, 344, r, 10, 1), ABYSS_STONE, 2.6) +
    shape(box(586, 334, 600, 344, r, 8, 0.8), ABYSS_STONE, 2.4) +
    shape(drawn(cliff, r, 22, 1.8), ABYSS_DEEP, 3.6) +
    shape(drawn(facet, r, 20, 1.2), ABYSS_ROCK, 3) +
    line('M936,300L952,296M944,252L962,246M968,186L984,180', 2.4, ABYSS_EDGE) +
    line(
      'M1004,92L1040,80L1070,88M1100,60L1140,46L1176,58M1020,150L1060,140M1150,120L1186,110',
      2.6,
      INK,
      { opacity: '.5' },
    ) +
    line('M1006,96L1040,84M1104,64L1140,50M1154,124L1186,114', 1.8, ABYSS_EDGE) +
    glowLine('M1060,110L1074,124L1066,142L1082,156', 1.8) +
    glowLine('M1180,150L1170,168L1182,184', 1.6) +
    shape(drawn(rim, r, 16, 1.2), ABYSS_STONE, 3.4) +
    line(
      'M1000,330L1014,330M1004,262L1020,268M1040,214L1052,226M1142,206L1134,220M1178,262L1164,270M1190,330L1178,330',
      2.2,
      INK,
      { opacity: '.55' },
    ) +
    shape(drawn(mouth, r, 16, 1.2), ABYSS_HOLE, 3.6) +
    soft(
      drawn(
        [
          [1044, 420],
          [1054, 334],
          [1094, 294],
          [1134, 334],
          [1146, 420],
        ],
        r,
        16,
        1,
      ),
      '#1D1629',
    ) +
    piece(
      'hule',
      `<ellipse cx="1094" cy="400" rx="70" ry="50" fill="${EMBER}" opacity=".3"/>` +
        `<ellipse cx="1094" cy="408" rx="44" ry="28" fill="${GLOW}" opacity=".5"/>` +
        `<ellipse cx="1094" cy="414" rx="20" ry="11" fill="${CREAM}" opacity=".6"/>`,
    ) +
    soft(
      drawn(
        [
          [1012, 420],
          [1062, 394],
          [1126, 394],
          [1178, 420],
        ],
        r,
        20,
        0.8,
      ),
      '#2A2138',
      { opacity: '.85' },
    ) +
    line('M1062,394L1126,394', 2, EMBER, { opacity: '.5' }) +
    fangs
      .map(([x, y, w, h]) =>
        shape(`M${x - w / 2},${y - 4}L${x + w / 2},${y - 4}L${x + 1},${y + h}Z`, ABYSS_STONE, 2.6),
      )
      .join('') +
    piece('glod-1', ember(150, 300, 2.6) + ember(176, 256, 2) + ember(138, 214, 1.6)) +
    piece('glod-2', ember(490, 302, 2.4) + ember(520, 262, 2) + ember(478, 222, 1.6)) +
    piece('glod-3', ember(760, 296, 2.4) + ember(742, 252, 1.8) + ember(776, 210, 1.4)) +
    piece('flagermus-1', bat(340, 160, 20)) +
    piece('flagermus-2', bat(880, 190, 15))
  );
};
