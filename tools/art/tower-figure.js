import fs from 'node:fs';
import path from 'node:path';
import * as art from './street.js';
import { SITE, outputTo } from './paths.js';
import { crownMount, figure, hats } from './flugt-runner.js';

const TOWER = path.join(SITE, 'taarnet');
const OUT = outputTo(TOWER);
const CELL = 140;
const HEAD = 40;
const REGION = CELL + HEAD;
const GAP = 6;
const COLUMNS = 7;

const squint =
  /<ellipse cx="([\d.]+)" cy="([\d.]+)" rx="3\.5" ry="4\.6" fill="#2B1D14"\/><circle[^>]*\/>/g;
const flatMouth = /<path d="M64,77Q70,82 73,79L76,77"/;

const towerBun = (random, x, y, width, mood) => {
  if (mood === 'blink')
    return art
      .bun(random, x, y, width, 'smile')
      .replace(
        squint,
        (all, cx, cy) =>
          `<path d="M${cx - 4.6},${cy - 0.6}Q${cx},${+cy + 3.4} ${+cx + 4.6},${cy - 0.6}" fill="none" stroke="${art.INK}" stroke-width="2.4" stroke-linecap="round"/>`,
      );
  if (mood === 'meh')
    return art.bun(random, x, y, width, 'smile').replace(flatMouth, '<path d="M63,79L77,79"');
  return art.bun(random, x, y, width, mood);
};

const STAND = [
  [7, 5],
  [-7, 5],
];
const WALK = [
  [34, 6],
  [16, 14],
  [-4, 8],
  [-32, 24],
  [-8, 70],
  [20, 40],
];

const poses = [
  ...WALK.map((_, i) => ({
    name: `gaa-${i + 1}`,
    pose: { lean: 5, legs: [WALK[(i + 3) % 6], WALK[i]], mood: 'smile' },
  })),
  { name: 'staa', pose: { lean: 0, legs: STAND, mood: 'smile' } },
  { name: 'blink', pose: { lean: 0, legs: STAND, mood: 'blink' } },
  { name: 'op', pose: { lean: -5, legs: STAND, mood: 'look' } },
  { name: 'jubel', pose: { lean: 0, legs: STAND, mood: 'grin' } },
  {
    name: 'hop-op',
    pose: {
      lean: 6,
      legs: [
        [60, 120],
        [40, 90],
      ],
      lift: 4,
      mood: 'grin',
    },
  },
  {
    name: 'hop-ned',
    pose: {
      lean: 4,
      legs: [
        [-6, 14],
        [22, 8],
      ],
      mood: 'grin',
    },
  },
  { name: 'trak', pose: { lean: 8, legs: STAND, mood: 'meh' } },
  {
    name: 'fryser',
    pose: {
      lean: 0,
      legs: [
        [3, 3],
        [-3, 3],
      ],
      mood: 'ouch',
    },
  },
  {
    name: 'kugle',
    pose: {
      lean: 0,
      legs: [
        [100, 170],
        [88, 160],
      ],
      lift: 10,
      mood: 'grin',
    },
  },
];

const rows = Math.ceil(poses.length / COLUMNS);
const placed = poses.map((entry, i) => ({
  ...entry,
  x: GAP + (i % COLUMNS) * (CELL + GAP),
  y: GAP + Math.floor(i / COLUMNS) * (REGION + GAP),
}));
const hatTop = GAP + rows * (REGION + GAP);
let hatLeft = GAP;
const hatCells = hats.map(hat => {
  const w = Math.round(hat.w * 100);
  const h = Math.round(hat.h * 100);
  const cell = { hat, x: hatLeft, y: hatTop, w, h };
  hatLeft += w + GAP;
  return cell;
});
const width = Math.max(GAP + COLUMNS * (CELL + GAP), hatLeft);
const height = hatTop + Math.max(...hatCells.map(cell => cell.h)) + GAP;

const clean = svg => svg.replace(/var\(--[\w-]+, ?([^)]+)\)/g, '$1');

const cellSvg = (x, y, w, h, body) =>
  `<svg x="${x}" y="${y}" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" overflow="hidden">${body}</svg>`;

const svg = clean(
  `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">${
    placed
      .map(({ x, y, pose }) => cellSvg(x, y + HEAD, CELL, CELL, figure({ ...pose, bun: towerBun })))
      .join('') + hatCells.map(({ hat, x, y, w, h }) => cellSvg(x, y, w, h, hat.draw())).join('')
  }</svg>\n`,
);
if (/<text|<script|<filter|filter=|href=|url\((?!#)|var\(/.test(svg))
  throw new Error('forbidden content');

const mountOf = pose => (pose.turn || pose.name === 'kugle' ? null : crownMount(pose));
const frameLines = placed.map(({ name, x, y, pose }) => {
  const mount = mountOf(pose) || crownMount({ ...pose, turn: 0 });
  const key = name.includes('-') ? `'${name}'` : name;
  return `    ${key}: { x: ${x}, y: ${y}, mount: [${mount.x}, ${Math.round((mount.y + HEAD) * 10) / 10}, ${mount.r}] },`;
});
const hatLines = hatCells.map(
  ({ hat, x, y, w, h }) =>
    `    ${hat.name.slice(4)}: { x: ${x}, y: ${y}, w: ${w}, h: ${h}, ax: ${hat.ax}, ay: ${hat.ay} },`,
);
const atlas = `export const FIGURE = {
  file: 'walker-figur.svg?v=2',
  width: ${width},
  height: ${height},
  cell: ${CELL},
  region: ${REGION},
  feet: [70, ${134 + HEAD}],
  frames: {
${frameLines.join('\n')}
  },
  hats: {
${hatLines.join('\n')}
  },
};
`;

fs.mkdirSync(OUT, { recursive: true });
fs.writeFileSync(path.join(OUT, 'walker-figur.svg'), svg);
fs.writeFileSync(path.join(OUT, 'walker', 'walker-atlas.js'), atlas);
console.log('walker-figur.svg', `${width}x${height}`, svg.length, 'bytes');
