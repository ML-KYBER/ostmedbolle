'use strict';
const art = require('./gade.js');
const { CAVE, GOLD, wrap, wave, sample, path, vertical } = require('./flugt-cave.js');

const { INK, CREAM, CHEESE, EMBER, FONDUE_HOT, GLOW } = art;
const { num, seeded, curve, wobble, oval, drawn, shape, soft, line, dot, ring, blob } = art;

const W = 1600;

const vein = (d, strength = 1) =>
  line(d, 16, EMBER, { opacity: num(0.07 * strength) }) +
  line(d, 2.6, EMBER, { opacity: num(0.42 * strength) }) +
  line(d, 1, GLOW, { opacity: num(0.4 * strength) });

const far = () => {
  const r = seeded(401);
  const masses =
    soft(blob(220, 700, 320, 420, 5, r, 10), CAVE.farShape) +
    soft(blob(760, 460, 260, 300, 4, r, 10), CAVE.farShape2) +
    soft(blob(1180, 820, 360, 360, 6, r, 10), CAVE.farShape) +
    soft(blob(1480, 300, 220, 260, 4, r, 10), CAVE.farShape2) +
    soft(blob(520, 1100, 300, 160, 4, r, 8), CAVE.farShape2);
  const veins =
    vein('M120,180Q180,260 150,340T210,520T180,700') +
    vein('M660,620Q720,700 700,780T760,940L800,1040M700,780L640,840', 0.8) +
    vein('M1040,140Q1100,220 1070,300T1120,440M1070,300L1010,350') +
    vein('M1380,640Q1440,720 1410,820T1470,1000', 0.7);
  return (
    `<rect x="-20" y="0" width="${W + 40}" height="1200" fill="${CAVE.far}"/>` +
    wrap(W, masses + veins)
  );
};

const pillar = (r, x, w, from, to) =>
  shape(
    drawn(
      [
        [x - w / 2, from],
        [x - w * 0.42, (from * 2 + to) / 3],
        [x - w * 0.5, (from + to * 2) / 3],
        [x - w / 2, to],
        [x + w / 2, to],
        [x + w * 0.46, (from + to * 2) / 3],
        [x + w * 0.52, (from * 2 + to) / 3],
        [x + w / 2, from],
      ],
      r,
      40,
      3,
    ),
    CAVE.mid,
    3,
  ) + line(`M${x - w * 0.32},${from + 20}L${x - w * 0.3},${to - 20}`, 4, CAVE.midEdge);

const hanging = (r, x, w, from, len) =>
  shape(
    drawn(
      [
        [x - w / 2, from],
        [x - w * 0.4, from + len * 0.5],
        [x - w * 0.12, from + len * 0.9],
        [x + w * 0.04, from + len],
        [x + w * 0.16, from + len * 0.88],
        [x + w * 0.44, from + len * 0.5],
        [x + w / 2, from],
      ],
      r,
      30,
      2,
    ),
    CAVE.mid,
    3,
  ) + line(`M${x - w * 0.26},${from + 10}L${x - w * 0.08},${from + len * 0.8}`, 3, CAVE.midEdge);

const mid = () => {
  const r = seeded(409);
  return wrap(
    W,
    pillar(r, 240, 120, -20, 1220) +
      hanging(r, 600, 90, -20, 400) +
      hanging(r, 1080, 70, -20, 280) +
      hanging(r, 1460, 110, -20, 520) +
      pillar(r, 860, 90, 1220, 760) +
      pillar(r, 1260, 150, -20, 1220),
  );
};

const roof = () => {
  const r = seeded(419);
  const edge = wave(W, 120, [
    [22, 3],
    [12, 7, 1],
    [6, 13, 2],
  ]);
  const points = sample(W, edge, 20);
  const teeth = Array.from({ length: 14 }, (_, i) => {
    const x = 50 + i * 112 + (r() - 0.5) * 40,
      len = 30 + r() * 70,
      w = 22 + r() * 20;
    return shape(
      `M${num(x - w / 2)},${num(edge(x) - 6)}L${num(x + w / 2)},${num(edge(x) - 6)}L${num(x + 2)},${num(edge(x) + len)}Z`,
      CAVE.roof,
      3,
    );
  }).join('');
  return (
    vertical('g-loft', 0, 160, [
      [0, CAVE.dark],
      [1, CAVE.roof],
    ]) +
    wrap(W, teeth) +
    `<path d="${path(points)}L${W + 40},-10L-40,-10Z" fill="url(#g-loft)"/>` +
    line(path(points.map(([x, y]) => [x, y - 6])), 4, CAVE.midEdge) +
    line(path(points), 3.4)
  );
};

const front = () => {
  const r = seeded(421);
  const mounds = Array.from({ length: 7 }, (_, i) => {
    const x = 60 + i * 230 + (r() - 0.5) * 80,
      w = 120 + r() * 120,
      h = 70 + r() * 120;
    return { x, w, h };
  });
  const content = mounds
    .map(
      ({ x, w, h }) =>
        shape(
          drawn(
            [
              [x - w / 2, 270],
              [x - w * 0.46, 250 - h * 0.4],
              [x - w * 0.24, 250 - h * 0.9],
              [x + w * 0.04, 250 - h],
              [x + w * 0.3, 250 - h * 0.8],
              [x + w / 2, 250 - h * 0.3],
              [x + w * 0.52, 270],
            ],
            r,
            30,
            3,
          ),
          CAVE.black,
          3,
        ) +
        line(
          `M${num(x - w * 0.3)},${num(250 - h * 0.82)}Q${num(x - w * 0.1)},${num(250 - h * 1.02)} ${num(x + w * 0.1)},${num(250 - h * 0.98)}`,
          3,
          CAVE.mid,
        ),
    )
    .join('');
  return wrap(W, content);
};

const emberVein = () => {
  const r = seeded(431);
  return (
    soft(blob(100, 150, 80, 136, 5, r, 4), CAVE.farShape2) +
    line('M96,20Q110,60 92,100T110,180T96,280M92,100L60,130M110,180L146,210', 18, EMBER, {
      opacity: '.12',
    }) +
    line('M96,20Q110,60 92,100T110,180T96,280M92,100L60,130M110,180L146,210', 3.2, FONDUE_HOT, {
      opacity: '.8',
    }) +
    line('M96,20Q110,60 92,100T110,180T96,280', 1.4, GLOW, { opacity: '.85' })
  );
};

const fondueFall = () => {
  const r = seeded(433);
  const left = [
    [92, 30],
    [90, 90],
    [94, 150],
    [90, 210],
    [92, 268],
  ];
  const right = left.map(([x, y]) => [x + 16, y]).reverse();
  return (
    shape(
      drawn(
        [
          [40, 0],
          [160, 0],
          [150, 30],
          [110, 40],
          [80, 40],
          [50, 30],
        ],
        r,
        20,
        1.4,
      ),
      CAVE.mid,
      3,
    ) +
    shape(curve([...left, ...right], true), FONDUE_HOT, 2.6) +
    line('M98,34L96,90L99,150L96,210L98,262', 3, GLOW, { opacity: '.8' }) +
    shape(curve(wobble(oval(100, 276, 40, 10, 18), r, 1)), FONDUE_HOT, 2.6) +
    soft(curve(wobble(oval(100, 275, 22, 4, 14), r, 0.6)), GLOW) +
    ring(66, 258, 4, EMBER, 2) +
    ring(136, 254, 3.4, FONDUE_HOT, 2) +
    ring(120, 240, 2.6, EMBER, 1.8)
  );
};

const sleepingBat = (x, y, s) =>
  line(
    `M${x - 4 * s},${y}L${x - 3 * s},${y + 6 * s}M${x + 4 * s},${y}L${x + 3 * s},${y + 6 * s}`,
    2.4,
  ) +
  shape(
    `M${num(x)},${num(y + 4 * s)}Q${num(x + 16 * s)},${num(y + 10 * s)} ${num(x + 13 * s)},${num(y + 34 * s)}Q${num(x + 8 * s)},${num(y + 50 * s)} ${num(x)},${num(y + 54 * s)}Q${num(x - 8 * s)},${num(y + 50 * s)} ${num(x - 13 * s)},${num(y + 34 * s)}Q${num(x - 16 * s)},${num(y + 10 * s)} ${num(x)},${num(y + 4 * s)}Z`,
    '#4A3B6E',
    2.6,
  ) +
  line(`M${num(x)},${num(y + 10 * s)}L${num(x)},${num(y + 40 * s)}`, 1.6, INK, { opacity: '.5' }) +
  line(
    `M${num(x - 7 * s)},${num(y + 44 * s)}q${num(3 * s)},${num(2 * s)} ${num(5 * s)},0M${num(x + 2 * s)},${num(y + 44 * s)}q${num(3 * s)},${num(2 * s)} ${num(5 * s)},0`,
    1.6,
    CREAM,
    { opacity: '.7' },
  );

const batFlock = () => {
  const r = seeded(439);
  return (
    shape(
      drawn(
        [
          [12, -6],
          [188, -6],
          [184, 38],
          [150, 52],
          [100, 46],
          [50, 54],
          [16, 38],
        ],
        r,
        24,
        1.6,
      ),
      CAVE.mid,
      3,
    ) +
    sleepingBat(52, 50, 1) +
    sleepingBat(100, 44, 1.2) +
    sleepingBat(150, 50, 0.9)
  );
};

const crystal = (x, base, w, h, tilt) =>
  shape(
    `M${num(x - w / 2)},${num(base)}L${num(x - w / 2 + tilt * 0.6)},${num(base - h * 0.78)}L${num(x + tilt)},${num(base - h)}L${num(x + w / 2 + tilt * 0.6)},${num(base - h * 0.78)}L${num(x + w / 2)},${num(base)}Z`,
    CHEESE,
    2.8,
  ) +
  soft(
    `M${num(x)},${num(base)}L${num(x + tilt * 0.6)},${num(base - h * 0.78)}L${num(x + w / 2 + tilt * 0.6)},${num(base - h * 0.78)}L${num(x + w / 2)},${num(base)}Z`,
    '#E89A1E',
    { opacity: '.8' },
  ) +
  line(
    `M${num(x - w * 0.24)},${num(base - 8)}L${num(x - w * 0.2 + tilt * 0.6)},${num(base - h * 0.72)}`,
    2.4,
    GOLD.cream,
    {
      opacity: '.85',
    },
  );

const crystals = () => {
  const r = seeded(443);
  return (
    dot(100, 210, 90, CHEESE, { opacity: '.05' }) +
    crystal(70, 270, 30, 120, -10) +
    crystal(140, 272, 26, 90, 10) +
    crystal(104, 276, 40, 180, 2) +
    crystal(46, 280, 20, 60, -8) +
    crystal(166, 280, 18, 50, 8) +
    shape(
      drawn(
        [
          [10, 300],
          [20, 270],
          [70, 262],
          [140, 264],
          [186, 274],
          [194, 300],
        ],
        r,
        20,
        1.4,
      ),
      CAVE.mid,
      3,
    )
  );
};

const backFrames = [
  { name: 'bag-fjern', w: 16, h: 12, ax: 0, ay: 0, tile: true, draw: far },
  { name: 'bag-midt', w: 16, h: 12, ax: 0, ay: 0, tile: true, draw: mid },
  { name: 'loft', w: 16, h: 2.5, ax: 0, ay: 0, tile: true, draw: roof },
  { name: 'for', w: 16, h: 2.5, ax: 0, ay: 250, tile: true, draw: front },
  { name: 'deko-aare', w: 2, h: 3, draw: emberVein },
  { name: 'deko-fald', w: 2, h: 3, ax: 100, ay: 0, draw: fondueFall },
  { name: 'deko-flok', w: 2, h: 3, ax: 100, ay: 0, draw: batFlock },
  { name: 'deko-krystal', w: 2, h: 3, ax: 100, ay: 300, draw: crystals },
];

module.exports = { backFrames };
