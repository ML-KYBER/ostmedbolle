import { PARCH, PARCH_DARK, PARCH_LIGHT, archWin, crease, shade } from '../street/castle-kit.js';
import { LEAF, PINK, SKY } from '../street/paint.js';
import { snowCap } from '../street/shapes.js';
import * as H from '../sea/hand.js';

const { C, CHEESE, CREAM, INK, ORANGE } = H;
const { box, curve, dot, drawn, line, num, oval, ring, seeded, shape, soft, wobble, word } = H;

const GROUND = 660;
const WALL = 268;
const LEFT = [16, 122];
const RIGHT = [478, 584];
const OPENING = { x1: 142, x2: 458, spring: 520, top: 392 };

const LIT = 'var(--lys, #FFF3D6)';
const TOWER = `var(--mur, ${PARCH_LIGHT})`;
const FRONT = `var(--mur, ${PARCH})`;
const TRIM = `var(--tag, ${PARCH_DARK})`;
const CRUST = 'var(--skorpe, #F0AE55)';
const SHINE = 'var(--skorpe-lys, #FFE0A6)';
const YELLOW = `var(--ost, ${CHEESE})`;

const bricks = (r, x1, x2, rows) =>
  line(
    rows
      .map(y => {
        const x = x1 + r() * (x2 - x1 - 30);
        return `M${num(x)},${num(y)}h${num(14 + r() * 14)}`;
      })
      .join(''),
    2.4,
    INK,
    { opacity: '.2' },
  );

/** A tower wears the upper half of a bun, with the cheese hanging over the edge. */
const bunRoof = (r, [x1, x2], base, high) => {
  const middle = (x1 + x2) / 2;
  const half = (x2 - x1) / 2 + 17;
  const at = (px, py) => [middle + px * half, base + py];
  const dome = curve(
    wobble(
      [
        ...Array.from({ length: 13 }, (_, i) => {
          const t = Math.PI + (Math.PI * i) / 12;
          return at(Math.cos(t), -12 + (high - 12) * Math.sin(t));
        }),
        at(0.98, -3),
        at(0.5, 0),
        at(0, 1),
        at(-0.5, 0),
        at(-0.98, -3),
      ],
      r,
      1.6,
    ),
  );
  const cheese = curve(
    wobble(
      [
        at(-1.08, -9),
        at(-0.4, -11),
        at(0.4, -9),
        at(1.08, -10),
        at(1.02, 3),
        at(0.78, 6),
        at(0.66, 25),
        at(0.5, 26),
        at(0.4, 6),
        at(-0.12, 5),
        at(-0.24, 17),
        at(-0.4, 17),
        at(-0.5, 5),
        at(-0.92, 4),
      ],
      r,
      1.2,
    ),
  );
  const seed = (px, py, angle) => {
    const [x, y] = at(px, py);
    return H.oblong(x, y, 5, 2.5, angle, '#B47A3E');
  };
  return (
    shape(cheese, YELLOW, 3.4) +
    shape(dome, CRUST, 3.6) +
    line(
      curve([at(-0.7, -high * 0.52), at(-0.5, -high * 0.76), at(-0.16, -high * 0.86)], false),
      6,
      SHINE,
    ) +
    seed(0.12, -high * 0.8, 12) +
    seed(0.46, -high * 0.66, -24) +
    seed(-0.34, -high * 0.5, 30) +
    seed(0.7, -high * 0.36, -48) +
    seed(0.04, -high * 0.46, -8)
  );
};

const flag = (r, x, y, color) =>
  line(`M${x},${y}V${y - 66}`, 5) +
  shape(
    drawn(
      [
        [x + 2, y - 64],
        [x + 50, y - 52],
        [x + 2, y - 36],
      ],
      r,
      12,
      1,
    ),
    color,
    3,
  ) +
  dot(x, y - 66, 4.4, CHEESE, { stroke: INK, 'stroke-width': '2.4' });

const lantern = (r, x, y) =>
  line(`M${x},${y - 34}V${y - 22}`, 3.4) +
  soft(H.egg(r, x, y, 30, 32), LIT, { opacity: 'var(--skaer, 0)' }) +
  shape(box(x - 11, y - 18, x + 11, y + 14, r, 12, 0.8), LIT, 3) +
  shape(box(x - 14, y - 24, x + 14, y - 16, r, 12, 0.6), TRIM, 2.8) +
  shape(box(x - 9, y + 13, x + 9, y + 20, r, 10, 0.6), TRIM, 2.6);

const tower = (r, [x1, x2], pennant, foot = GROUND) => {
  const middle = (x1 + x2) / 2;
  return (
    flag(r, middle, WALL - 118, pennant) +
    shape(box(x1, WALL - 26, x2, GROUND, r, 40, 1.8), TOWER, 3.6) +
    shade(x2 - 34, WALL - 24, x2 - 2, GROUND - 2, r, 0.1) +
    bricks(r, x1 + 8, x2 - 8, [WALL + 20, WALL + 124, WALL + 158, WALL + 262, WALL + 300]) +
    archWin(r, middle, WALL + 34, 34, 70) +
    shape(box(x1 - 7, WALL + 178, x2 + 7, WALL + 194, r, 30, 1), TRIM, 3.4) +
    lantern(r, middle, WALL + 238) +
    shape(box(x1 - 6, GROUND - 24, x2 + 6, foot, r, 30, 1.2), TRIM, 3.4) +
    bunRoof(r, [x1, x2], WALL - 28, 92)
  );
};

const wall = r => {
  const { x1, x2, spring, top } = OPENING;
  const [from, to] = [LEFT[1] - 6, RIGHT[0] + 6];
  const teeth = 6;
  const wide = (to - from) / (teeth + (teeth - 1) * 0.7);
  const snow = Array.from({ length: teeth }, (_, i) => {
    const x = from + i * wide * 1.7;
    return snowCap(
      [
        [x - 3, WALL - 37],
        [x + wide + 3, WALL - 38],
        [x + wide + 2, WALL - 27],
        [x - 2, WALL - 28],
      ],
      r,
    );
  }).join('');
  const edge = Array.from({ length: teeth }, (_, i) => {
    const x = from + i * wide * 1.7;
    return `${i ? `V${WALL}` : `M${num(from)},${WALL + 60}V${WALL - 30}`}${i ? `H${num(x)}V${WALL - 30}` : ''}H${num(x + wide)}`;
  }).join('');
  const arch = `V${GROUND}H${x2}V${spring}C${x2},${top + 34} ${x2 - 62},${top} ${(x1 + x2) / 2},${top}C${x1 + 62},${top} ${x1},${top + 34} ${x1},${spring}V${GROUND}H${num(from)}Z`;
  const rim = `M${x1 - 1},${GROUND}V${spring}C${x1},${top + 34} ${x1 + 62},${top} ${(x1 + x2) / 2},${top}C${x2 - 62},${top} ${x2},${top + 34} ${x2 + 1},${spring}V${GROUND}`;
  return (
    shape(`${edge}${arch}`, FRONT, 3.6) +
    snow +
    bricks(r, from + 10, to - 10, [WALL + 14, WALL + 26, WALL + 20]) +
    line(rim, 21) +
    line(rim, 14.4, TRIM) +
    line(
      `M${x1 - 9},${spring + 44}h18M${x1 - 9},${spring + 94}h18M${x2 - 9},${spring + 44}h18M${x2 - 9},${spring + 94}h18M${x1 - 6},${spring - 30}l17,6M${x1 + 26},${top + 34}l12,14M${x1 + 78},${top + 1}l6,16M${x2 + 6},${spring - 30}l-17,6M${x2 - 26},${top + 34}l-12,14M${x2 - 78},${top + 1}l-6,16`,
      2.4,
      INK,
      { opacity: '.4' },
    ) +
    crease(from + 14, WALL + 6, GROUND - 6, 3)
  );
};

const portcullis = () => {
  const { x1, x2, top } = OPENING;
  const middle = (x1 + x2) / 2;
  const bars = [-3, -2, -1, 0, 1, 2, 3]
    .map(k => {
      const x = middle + k * 34;
      const y = top + 26 - Math.abs(k) * 0.5 + (Math.abs(k) === 3 ? 12 : 0);
      return `M${x},${top + 6 + Math.abs(k) ** 2 * 3}V${num(y)}l-5,1l5,12l5,-12l-5,-1`;
    })
    .join('');
  return line(bars, 5.4) + line(bars, 1.8, '#6B5342');
};

const ropes = foot => {
  const hanging = `M168,250V${foot}M432,246V${foot - 3}`;
  return line(hanging, 7) + line(hanging, 3, C.rope);
};

/** Hangs in front of the arch, and lower on a screen where there is no room for it at the top. */
const sign = () => {
  const r = seeded(7113);
  const board = drawn(
    [
      [112, 296],
      [488, 288],
      [492, 380],
      [108, 386],
    ],
    r,
    34,
    2,
  );
  const letters = word('Bollebyen', 300, 337, 330, 76, ORANGE);
  return (
    ropes(294) +
    `<g transform="translate(5 6)">${soft(board, INK)}</g>` +
    shape(board, CREAM, 4) +
    line('M126,306Q300,298 474,301M124,376Q300,378 476,371', 2, INK, { opacity: '.16' }) +
    letters.replace('/>', ` stroke="${INK}" stroke-width="7" paint-order="stroke"/>`) +
    [
      [126, 341],
      [474, 335],
    ]
      .map(([x, y]) => ring(x, y, 5, C.stone, 2.4))
      .join('')
  );
};

const ivy = (r, leaves) =>
  leaves
    .map(
      ([x, y, a]) =>
        shape(curve(wobble(oval(x, y, a, a * 0.8, 9), r, a * 0.4)), LEAF, 2.6) +
        line(`M${num(x - a * 0.4)},${y}q${num(a * 0.4)},-3 ${num(a * 0.8)},0`, 1.8, INK, {
          opacity: '.35',
        }),
    )
    .join('');

const IVY_LEFT = [
  [22, 628, 15],
  [40, 640, 17],
  [18, 602, 12],
  [62, 644, 13],
  [24, 576, 10],
];
const IVY_RIGHT = [
  [578, 640, 15],
  [560, 648, 12],
  [586, 616, 11],
];

const bunting = r => {
  const [a, b] = [
    [122, 236],
    [478, 236],
  ];
  const sag = 34;
  const count = 9;
  const at = t => [a[0] + (b[0] - a[0]) * t, a[1] + 4 * sag * t * (1 - t)];
  const colors = [ORANGE, CHEESE, SKY, PINK, LEAF];
  const pieces = Array.from({ length: count }, (_, i) => {
    const [x, y] = at((i + 0.5) / count);
    return shape(
      drawn(
        [
          [x - 12, y - 1],
          [x + 12, y - 1],
          [x + 1, y + 25],
        ],
        r,
        12,
        0.8,
      ),
      colors[i % colors.length],
      2.6,
    );
  }).join('');
  const rope = Array.from({ length: 13 }, (_, i) =>
    at(i / 12)
      .map(num)
      .join(','),
  ).join('L');
  return line(`M${rope}`, 3.2) + pieces;
};

const behind = () => {
  const r = seeded(7103);
  return (
    wall(r) + ropes(384) + bunting(r) + portcullis() + tower(r, LEFT, ORANGE) + ivy(r, IVY_LEFT)
  );
};

/** What he walks behind on his way through. */
const before = () => {
  const r = seeded(7109);
  return tower(r, RIGHT, SKY, GROUND + 12) + ivy(r, IVY_RIGHT);
};

const PIVOT = [24, 34];

const post = () => {
  const r = seeded(7121);
  const [x, y] = PIVOT;
  const pole = box(x - 13, y - 18, x + 13, 112, r, 22, 1);
  const bands = [0, 1, 2]
    .map(i => soft(`M${x - 12},${y + 4 + i * 26}h24v13h-24Z`, ORANGE))
    .join('');
  return (
    shape(pole, CREAM, 3.4) +
    bands +
    shape(pole, 'none', 3.4) +
    shape(box(x - 19, 106, x + 19, 118, r, 18, 0.8), C.iron, 3) +
    dot(x, y - 24, 9, CHEESE, { stroke: INK, 'stroke-width': '3' })
  );
};

const arm = () => {
  const r = seeded(7127);
  const [x, y] = PIVOT;
  const end = 176;
  const beam = drawn(
    [
      [x - 18, y - 9],
      [end, y - 7],
      [end, y + 7],
      [x - 18, y + 9],
    ],
    r,
    26,
    0.8,
  );
  const stripes = [0, 1, 2, 3]
    .map(i => soft(`M${x + 22 + i * 34},${y - 8}h17l5,15h-17Z`, ORANGE))
    .join('');
  return (
    shape(beam, CREAM, 3.4) +
    stripes +
    shape(beam, 'none', 3.4) +
    dot(end - 2, y, 8.5, C.red, { stroke: INK, 'stroke-width': '3' }) +
    dot(x, y, 7.5, C.iron, { stroke: INK, 'stroke-width': '3' }) +
    dot(x, y, 2.4, CREAM)
  );
};

const VIEW = `0 0 600 ${GROUND}`;
const BARRIER = '0 0 190 118';

export default [
  ['byport', VIEW, behind, true],
  ['byport-for', VIEW, before, true],
  ['port-skilt', VIEW, sign, true],
  ['port-stolpe', BARRIER, post, true],
  ['port-bom', BARRIER, arm, true],
];
