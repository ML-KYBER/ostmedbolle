'use strict';
const art = require('./gade.js');

const { INK, CREAM, CHEESE, ORANGE, ORANGE_DARK, CRUST, EMBER, FONDUE_HOT } = art;
const { num, seeded, curve, oval, star, drawn, box, shape, soft, line, dot, ring } = art;

const PACK = '#9AA8C8',
  PACK_DARK = '#6E7A99',
  SMOKE = '#FFF6E6',
  SMOKE_SHADE = '#C9B9A6',
  DUST = '#7A6A8E',
  DUST_LIGHT = '#9A8AAE',
  FLAME_CORE = '#FFF3D6',
  HIP = [68, 124],
  GROUND = 175,
  THIGH = 19,
  SHIN = 21,
  SCALE = 0.7,
  FEET = [70, 134];

const rad = degrees => (degrees * Math.PI) / 180;

const shoePoints = [
  [-9, -2],
  [13, -2],
  [16, 13],
  [-12, 13],
];

const legGeometry = ([hx, hy], thigh, bend) => {
  const knee = [hx + THIGH * Math.sin(rad(thigh)), hy + THIGH * Math.cos(rad(thigh))],
    shinAngle = thigh - bend,
    ankle = [knee[0] + SHIN * Math.sin(rad(shinAngle)), knee[1] + SHIN * Math.cos(rad(shinAngle))];
  return { knee, ankle, shinAngle };
};

const shoe = (random, [ax, ay], tilt, color) => {
  const turn = rad(tilt),
    points = shoePoints.map(([x, y]) => [
      ax + x * Math.cos(turn) - y * Math.sin(turn),
      ay + x * Math.sin(turn) + y * Math.cos(turn),
    ]);
  return shape(drawn(points, random, 6, 0.6), color, 3);
};

const leg = (random, hip, thigh, bend, color) => {
  const { knee, ankle, shinAngle } = legGeometry(hip, thigh, bend),
    d = `M${num(hip[0])},${num(hip[1])}L${num(knee[0])},${num(knee[1])}L${num(ankle[0])},${num(ankle[1])}`;
  return line(d, 7.4) + shoe(random, ankle, Math.max(-50, Math.min(40, -shinAngle * 0.6)), color);
};

const lowestFoot = (hip, thigh, bend) => legGeometry(hip, thigh, bend).ankle[1] + 13;

const crack = () =>
  line('M80,28L90,40L84,52M90,40L104,38L112,46M90,40L98,28', 3.4) +
  line('M80,28L90,40L84,52M90,40L104,38L112,46M90,40L98,28', 1.6, '#FFFFFF');

const jetFlame = big => {
  const tip = big ? 66 : 50,
    flare = big ? 13 : 10;
  return (
    shape(
      curve(
        [
          [20, 118],
          [36, 118],
          [36 + flare * 0.3, 118 + tip * 0.45],
          [28 + (big ? 2 : -3), 118 + tip],
          [20 - flare * 0.3, 118 + tip * 0.45],
        ],
        true,
      ),
      FONDUE_HOT,
      3,
    ) +
    soft(
      curve(
        [
          [23, 120],
          [33, 120],
          [33, 118 + tip * 0.4],
          [28 + (big ? 1 : -2), 118 + tip * 0.75],
          [23, 118 + tip * 0.4],
        ],
        true,
      ),
      EMBER,
    ) +
    soft(curve(oval(28, 126 + tip * 0.12, 4, tip * 0.18, 12)), FLAME_CORE)
  );
};

const pack = random =>
  `<g transform="matrix(-1 0 0 1 140 0)">${shape(box(98, 72, 128, 118, random, 8, 1.2), PACK, 3.2)}</g>` +
  line('M18,84L36,84M18,96L36,96', 2.2, INK, { opacity: '.4' }) +
  shape('M20,116L36,116L34,124L22,124Z', PACK_DARK, 2.6);

const helmet = (mood, { cracked = false } = {}) => {
  const r = seeded(67);
  const back = pack(r);
  return (
    back +
    line('M70,30L70,10', 3.2) +
    dot(70, 8, 4.5, ORANGE, { stroke: INK, 'stroke-width': '2.4' }) +
    art.bun(r, 70, 112, 92, mood) +
    `<ellipse cx="70" cy="76" rx="58" ry="52" fill="rgba(255,255,255,.22)" stroke="${INK}" stroke-width="3.6"/>` +
    line(
      curve(
        [
          [26, 64],
          [36, 42],
          [56, 30],
        ],
        false,
      ),
      4,
      '#FFFFFF',
      { opacity: '.85' },
    ) +
    (cracked ? crack() : '')
  );
};

const HIPS = [
  [HIP[0] - 8, HIP[1]],
  [HIP[0] + 6, HIP[1]],
];

const bodyDrop = (legs, lift) =>
  GROUND - Math.max(...legs.map(([thigh, bend], i) => lowestFoot(HIPS[i], thigh, bend))) - lift;

const figure = ({
  lean,
  legs,
  mood = 'look',
  lift = 0,
  flame = null,
  cracked = false,
  turn = 0,
}) => {
  const r = seeded(73);
  const dy = bodyDrop(legs, lift);
  const legsSvg = legs
    .map(([thigh, bend], i) => leg(r, HIPS[i], thigh, bend, i === 0 ? ORANGE_DARK : ORANGE))
    .join('');
  const body = `<g transform="rotate(${lean} ${HIP[0]} ${HIP[1]})">${flame === null ? '' : jetFlame(flame)}${helmet(mood, { cracked })}</g>`;
  const inner = `<g transform="translate(0 ${num(dy)})">${legsSvg}${body}</g>`;
  const placed = `<g transform="translate(${num(FEET[0] - HIP[0] * SCALE)} ${num(FEET[1] - GROUND * SCALE)}) scale(${SCALE})">${inner}</g>`;
  return turn ? `<g transform="rotate(${turn} 70 74)">${placed}</g>` : placed;
};

const RUN = [
  [34, 12],
  [8, 26],
  [-30, 16],
  [-40, 96],
  [10, 118],
  [50, 62],
];
const RUN_LIFT = [0, 0, 5, 0, 0, 5];

const runFrames = RUN.map((_, i) => ({
  name: `loeb-${i + 1}`,
  w: 1.4,
  h: 1.4,
  anchor: 'feet',
  pose: {
    lean: 14,
    legs: [RUN[(i + 3) % 6], RUN[i]],
    lift: RUN_LIFT[i],
  },
}));

const poses = [
  ...runFrames,
  {
    name: 'hop-op',
    w: 1.4,
    h: 1.4,
    anchor: 'feet',
    pose: {
      lean: 6,
      legs: [
        [60, 120],
        [40, 90],
      ],
      lift: 4,
    },
  },
  {
    name: 'hop-ned',
    w: 1.4,
    h: 1.4,
    anchor: 'feet',
    pose: {
      lean: 4,
      legs: [
        [-6, 14],
        [22, 8],
      ],
      lift: 0,
    },
  },
  {
    name: 'flyv-1',
    w: 1.4,
    h: 1.4,
    anchor: 'feet',
    pose: {
      lean: 16,
      legs: [
        [-30, 40],
        [-14, 30],
      ],
      lift: 2,
      flame: true,
      mood: 'grin',
    },
  },
  {
    name: 'flyv-2',
    w: 1.4,
    h: 1.4,
    anchor: 'feet',
    pose: {
      lean: 16,
      legs: [
        [-36, 30],
        [-20, 44],
      ],
      lift: 2,
      flame: false,
      mood: 'grin',
    },
  },
  {
    name: 'stoed',
    w: 1.4,
    h: 1.4,
    anchor: 'feet',
    pose: {
      lean: -14,
      legs: [
        [34, 20],
        [-20, 10],
      ],
      lift: 0,
      mood: 'ouch',
      cracked: true,
    },
  },
  {
    name: 'fald',
    w: 1.4,
    h: 1.4,
    anchor: 'feet',
    pose: {
      lean: 0,
      legs: [
        [70, 40],
        [110, 70],
      ],
      lift: 6,
      mood: 'ouch',
      cracked: true,
      turn: -100,
    },
  },
];

const runner = poses.map(frame => ({ ...frame, draw: () => figure(frame.pose) }));

const crownMount = ({ lean, legs, lift = 0, turn = 0 }) => {
  const dy = bodyDrop(legs, lift),
    turnLean = rad(lean),
    [cx, cy] = [70 - HIP[0], 24 - HIP[1]],
    kx = HIP[0] + cx * Math.cos(turnLean) - cy * Math.sin(turnLean),
    ky = HIP[1] + cx * Math.sin(turnLean) + cy * Math.cos(turnLean) + dy;
  let x = FEET[0] - HIP[0] * SCALE + kx * SCALE,
    y = FEET[1] - GROUND * SCALE + ky * SCALE;
  if (turn) {
    const a = rad(turn),
      [ox, oy] = [x - 70, y - 74];
    [x, y] = [70 + ox * Math.cos(a) - oy * Math.sin(a), 74 + ox * Math.sin(a) + oy * Math.cos(a)];
  }
  return { x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10, r: lean + turn };
};

const mounts = poses.map(frame => [frame.name, crownMount(frame.pose)]);

const HAT_CELL = { x: 5, y: -50, w: 0.91, h: 0.84 },
  HAT_CELLS = {
    sydvest: { x: -2, y: -30, w: 1.02, h: 1.2 },
    dykker: { x: 0, y: -14, w: 1.02, h: 1.1 },
    maage: { x: 0, y: -60, w: 0.94, h: 0.84 },
  },
  TURNED = new Set(['nisse', 'sydvest']);

const hats = [...art.HATS, ...art.SEA_HATS].map(hat => {
  const cell = HAT_CELLS[hat.id] || HAT_CELL;
  return {
    name: `hat-${hat.id}`,
    w: cell.w,
    h: cell.h,
    ax: Math.round((70 - cell.x) * SCALE * 10) / 10,
    ay: Math.round((24 - cell.y) * SCALE * 10) / 10,
    draw: () =>
      `<g transform="scale(${SCALE}) translate(${-cell.x} ${-cell.y})">${
        TURNED.has(hat.id) ? `<g transform="matrix(-1 0 0 1 140 0)">${hat.draw()}</g>` : hat.draw()
      }</g>`,
  };
});

const puff = (size, fade) => {
  const c = 40,
    s = size;
  return (
    `<g opacity="${fade}">` +
    ring(c - s * 0.45, c + s * 0.25, s * 0.5, SMOKE, 2.4) +
    ring(c + s * 0.4, c + s * 0.2, s * 0.56, SMOKE, 2.4) +
    ring(c, c - s * 0.2, s * 0.64, SMOKE, 2.4) +
    soft(curve(oval(c - s * 0.2, c - s * 0.4, s * 0.22, s * 0.14, 10)), '#FFFFFF', {
      opacity: '.8',
    }) +
    `</g>`
  );
};

const dust = step => {
  const r = seeded(281 + step);
  const spread = 12 + step * 9,
    size = 8 + step * 2.5,
    fade = [0.95, 0.7, 0.4][step];
  return (
    `<g opacity="${fade}">` +
    [-1, 1]
      .map(
        side =>
          soft(art.blob(50 + side * spread, 38 - step * 3, size, size * 0.75, 4, r), DUST_LIGHT) +
          soft(
            art.blob(
              50 + side * (spread + size * 0.6),
              42 - step * 2,
              size * 0.6,
              size * 0.5,
              4,
              r,
            ),
            SMOKE_SHADE,
          ) +
          line(
            `M${num(50 + side * (spread - size * 0.6))},${num(30 - step * 3)}q${num(side * size * 0.5)},${num(-size * 0.4)} ${num(side * size)},0`,
            1.8,
            INK,
            { opacity: '.35' },
          ),
      )
      .join('') +
    `</g>`
  );
};

const crumb = kind => {
  const r = seeded(283 + kind);
  const color = [CRUST, '#F0AE55', CHEESE][kind];
  const points = [
    [
      [5, 9],
      [16, 4],
      [21, 14],
      [11, 21],
    ],
    [
      [4, 12],
      [12, 4],
      [21, 9],
      [18, 19],
      [8, 20],
    ],
    [
      [6, 6],
      [20, 8],
      [12, 20],
    ],
  ][kind];
  return shape(drawn(points, r, 6, 0.6), color, 2.4);
};

const sparkleFrame = big =>
  big
    ? shape(curve(star(25, 25, 22, 7, 4)), CHEESE, 2.8) +
      shape(curve(star(25, 25, 10, 3.6, 4)), CREAM, 1.6)
    : shape(curve(star(25, 25, 16, 5.6, 4, Math.PI / 4)), CHEESE, 2.6) +
      dot(25, 25, 4, CREAM) +
      shape(curve(star(41, 11, 6, 2.2, 4)), CREAM, 1.6);

const effects = [
  ...[0, 1, 2].map(i => ({
    name: `pust-${i + 1}`,
    w: 0.8,
    h: 0.8,
    anchor: 'middle',
    draw: () => puff([14, 20, 25][i], [1, 0.9, 0.65][i]),
  })),
  ...[0, 1, 2].map(i => ({
    name: `stoev-${i + 1}`,
    w: 1,
    h: 0.5,
    anchor: 'feet',
    draw: () => dust(i),
  })),
  ...[0, 1, 2].map(i => ({
    name: `krumme-${i + 1}`,
    w: 0.25,
    h: 0.25,
    anchor: 'middle',
    draw: () => crumb(i),
  })),
  { name: 'gnist-1', w: 0.5, h: 0.5, anchor: 'middle', draw: () => sparkleFrame(true) },
  { name: 'gnist-2', w: 0.5, h: 0.5, anchor: 'middle', draw: () => sparkleFrame(false) },
];

const slice = () =>
  `<g transform="rotate(-12 35 35) translate(35 36) scale(1.22) translate(-26 -27)">` +
  `<path d="M4,40L44,40L44,10Z" fill="${CREAM}" stroke="${CREAM}" stroke-width="7" stroke-linejoin="round"/>` +
  art.cheeseSlice() +
  `</g>` +
  shape(curve(star(16, 16, 8, 2.8, 4)), CREAM, 1.8);

const pickups = [{ name: 'skive', w: 0.7, h: 0.7, anchor: 'middle', draw: slice }];

module.exports = { runner, effects, pickups, hats, mounts };
