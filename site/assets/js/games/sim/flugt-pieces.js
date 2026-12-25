import { RUNNER, SIZES, speedAt } from './flugt-world.js';
import { createLakeParts, createParts } from './flugt-parts.js';

const BREATHER = [1.2, 1, 0.8, 0.6];
const GATES = [
  [5, 6],
  [5, 7],
  [6, 8],
  [7, 9],
];
const ROCKS = { S: SIZES.small, W: SIZES.wide, T: SIZES.tall };
const PITS = { p: [0.35, 0.55], p1: [0.35, 0.5], p2: [0.5, 0.65], p3: [0.65, 0.75] };
const OPENER = ['sten', 'bred', 'par', 'skiver', 'hoj-skive'];
const OPENER_BREATHER = 1.6;

const RUN_PIECES = [
  ['sten', 0, 'S ^tap2'],
  ['bred', 0, 'W ^mid2'],
  ['hoj', 0, 'T ^full3'],
  ['par', 0, 'S S ^mid2'],
  ['trio', 0, 'S S S ^full3'],
  ['to-hop', 0, 'S ^tap2 _ S ^tap2'],
  ['trappe', 0, 'S ^tap2 - W - T ^full2'],
  ['skiver', 0, '*'],
  ['lav-hoj', 0, 'S _ T ^full3'],
  ['bred-sten', 0, 'W ^mid1 _ S ^tap2'],
  ['hoj-skive', 0, 'S ^full1+'],
  ['hul-lille', 1, 'p1 ^mid2'],
  ['hul', 1, 'p2 ^full2'],
  ['hul-lang', 1, 'p3 ^full3'],
  ['hul-sten', 1, 'p ^mid1 _ S ^tap2'],
  ['sten-hul', 1, 'S _ p ^full2'],
  ['to-huller', 1, 'p1 ^mid1 _ p ^mid1'],
  ['hul-bred', 1, 'p1 _ W ^mid2'],
  ['flagermus-lav', 2, 'B ^mid2'],
  ['flagermus-hoj', 2, 'H o'],
  ['sten-flagermus', 2, 'S _ B ^mid1'],
  ['flagermus-sten', 2, 'H - S ^tap2'],
  ['to-flagermus', 2, 'B ^mid1 _ B ^mid1'],
  ['hul-flagermus', 2, 'p ^mid1 _ B'],
  ['sten-hul-sten', 3, 'S - p ^mid1 - S'],
  ['flagermus-trappe', 3, 'B ^mid1 - H'],
  ['hul-hoj', 3, 'p - T ^full2'],
  ['stime', 3, 'S S ^mid1 - H'],
].map(([name, zone, plan]) => ({ name, zone, plan }));

const LAKE_PIECES = [
  ['port', 0, 0, 'G s'],
  ['port-tom', 0, 0, 'G'],
  ['port-risiko', 0, 0, 'G r'],
  ['trappe-op', 0, 0, 'G s G+ G+ s'],
  ['trappe-ned', 0, 0, 'G G- s G-'],
  ['zigzag', 0, 0, 'G s G~ s'],
  ['tunnel', 0, 0, 'G g t'],
  ['hojt', 0, 0, 'G+ h'],
  ['lavt', 0, 0, 'G- l'],
  ['drypsten', 1, 0, 'G d s'],
  ['lang-tunnel', 1, 0, 'G g t g t'],
  ['flok', 2, 0, 'F s'],
  ['flok3', 2, 0, 'F3'],
  ['flok-port', 2, 0, 'F G s'],
  ['lygte', 0, 2, 'G s L G'],
  ['lygte-skive', 0, 2, 'L u G'],
  ['lygte-lav', 3, 2, 'G Lo G'],
].map(([name, zone, lake, plan]) => ({
  name,
  zone,
  lake,
  plan,
  gates: plan.match(/[GdFL]/g).length,
}));

const FIRST_LAKE = { name: 'forste-so', plan: 'G s G s G s', gates: 3, easy: true };

export const PIECE_LIST = [
  ...RUN_PIECES.map(({ name, zone }) => ({ name, zone, lake: 0, kind: 'run' })),
  ...LAKE_PIECES.map(({ name, zone, lake }) => ({ name, zone, lake, kind: 'lake' })),
];

function buildRun(parts, plan) {
  const items = [];
  let x = 0;
  let from = 0;
  for (const token of plan.split(' ')) {
    const middle = (from + x) / 2;
    if (ROCKS[token]) {
      const [w, h] = ROCKS[token];
      items.push({ k: 'rock', x, w, h });
      x += w;
    } else if (PITS[token]) {
      const w = parts.full * parts.between(...PITS[token]);
      items.push({ k: 'pit', x, w });
      x += w;
    } else if (token === 'B' || token === 'H') {
      const bottom = token === 'B' ? 0.45 : parts.between(1.3, 1.6);
      items.push(parts.bat(x + 0.4, bottom + SIZES.bat[1] / 2));
      x += 0.8;
    } else if (token === '_' || token === '-') {
      x += parts.after(token === '_' ? 0.3 : 0.2);
      from = x;
    } else if (token[0] === '^') {
      const [, kind, count, lift] = token.match(/\^([a-z]+)(\d)(\+?)/);
      items.push(...parts.hop(middle, kind, +count, lift ? 0.35 : 0));
    } else if (token === 'o') items.push(parts.slice(middle, RUNNER.h / 2));
    else if (token === '*') {
      items.push(...parts.hop(parts.full * 0.6, 'full', 3, 0));
      x += parts.full;
    }
  }
  return { len: x + parts.full, items };
}

const HALF_GAP = SIZES.gap / 2;

const biasOf = (mark, lane) => {
  if (mark === '+') return 1;
  if (mark === '-') return -1;
  if (mark === '~') return lane > 5.5 ? -1 : 1;
  return 0;
};

const isGate = token => 'GdFL'.includes(token[0]);

const gap = (parts, x, lane) => [parts.gap(x, lane)];

const flock = (parts, x, lane, token) => {
  const half = parts.opening / 2;
  const below = lane - half - 0.12;
  const above = lane + half + 0.12;
  const heights = [];
  if (below > 0.7) heights.push(below);
  if (above < 10.1) heights.push(above);
  if (token === 'F3' && above + 1 < 10.1) heights.push(above + 1);
  else if (token === 'F3' && below - 1 > 0.7) heights.push(below - 1);
  return heights.map(y => parts.bat(x + HALF_GAP, y));
};

const lantern = (parts, x, lane, token) => {
  const low = token === 'Lo';
  const bottom = low ? lane + 0.25 : lane + parts.opening / 2 - 0.5;
  return [parts.lantern(x + HALF_GAP, bottom, low ? 0.55 : 0.5)];
};

const riskySlice = (parts, x, lane) => {
  const side = parts.between(0, 1) < 0.5 ? 1 : -1;
  return [parts.slice(x + HALF_GAP, lane + side * (parts.opening / 2 - 0.55))];
};

const LAKE_ITEMS = {
  G: gap,
  d: gap,
  g: gap,
  F: flock,
  L: lantern,
  s: (parts, x, lane) => [parts.slice(x + HALF_GAP, lane)],
  r: riskySlice,
  h: (parts, x, lane) => [parts.slice(x + HALF_GAP, lane + 0.5)],
  l: (parts, x, lane) => [parts.slice(x + HALF_GAP, lane - 0.5)],
  u: (parts, x, lane) => [parts.slice(x + HALF_GAP, lane - parts.opening / 2 + 0.55)],
  t: (parts, x, lane) => [parts.slice(x, lane)],
};

function buildLake(parts, { plan, easy }, startLane) {
  const items = [];
  const space = parts.space * (easy ? 1.15 : 1);
  let x = 0;
  let lane = startLane;
  plan.split(' ').forEach((token, index) => {
    if (index && isGate(token)) {
      const distance = token === 'd' ? space * 0.8 : space;
      x += distance;
      if (token[0] !== 'L') lane = parts.nextLane(lane, distance, biasOf(token[1], lane));
    }
    if (token === 'g') x += SIZES.gap;
    items.push(...LAKE_ITEMS[token[0]](parts, x, lane, token));
  });
  return { items, last: x, lane };
}

function pickWeighted(random, list, weight) {
  let total = 0;
  for (const entry of list) total += weight(entry);
  let roll = random() * total;
  for (const entry of list) {
    roll -= weight(entry);
    if (roll < 0) return entry;
  }
  return list[list.length - 1];
}

const runPiecesFor = ({ zone, last, lakes }) =>
  RUN_PIECES.filter(
    piece =>
      piece.zone <= zone && piece.name !== last && (lakes > 0 || OPENER.includes(piece.name)),
  );

const lakePiecesFor = ({ zone, lakes }, left) =>
  LAKE_PIECES.filter(piece => piece.zone <= zone && piece.lake <= lakes && piece.gates <= left);

const named = (pieces, name) => pieces.filter(piece => piece.name === name);

export function layRun(ctx, only) {
  const { zone, speed } = ctx;
  const open = only ? named(RUN_PIECES, only) : runPiecesFor(ctx);
  const piece = pickWeighted(ctx.random, open, ({ zone: from }) =>
    from === zone && zone > 0 ? 3 : 1,
  );
  const { len, items } = buildRun(createParts(ctx), piece.plan);
  const breather = ctx.lakes > 0 ? BREATHER[zone] : OPENER_BREATHER;
  return { name: piece.name, lead: breather * speed, len, items };
}

export function layLake(ctx, only) {
  const { zone, speed } = ctx;
  const lead = Math.max(BREATHER[zone], 1) * speed;
  const items = [];
  const [few, many] = GATES[zone];
  const first = ctx.lakes === 0 && !only;
  const weight = ({ zone: from }) => (from === zone && zone > 1 ? 2 : 1);
  const openPieces = left => {
    if (first) return [FIRST_LAKE];
    return only ? named(LAKE_PIECES, only) : lakePiecesFor(ctx, left);
  };
  let left = first ? 3 : Math.floor(ctx.random() * (many - few + 1)) + few;
  let gate = lead + 1.4 * speed;
  let lane = 3.6 + ctx.random() * 1.4;
  let space = 0;
  let name = '';
  while (left > 0) {
    const speedThere = speedAt(ctx.metres + gate);
    const parts = createLakeParts({ ...ctx, speed: speedThere, easy: first }, zone);
    const piece = pickWeighted(ctx.random, openPieces(left), weight);
    space = parts.space;
    if (name) {
      const from = lane;
      lane = parts.nextLane(lane, space, biasOf(piece.plan.split(' ')[0][1], lane));
      items.push(parts.slice(gate - space / 2 + HALF_GAP, (from + lane) / 2));
    }
    const lake = buildLake(parts, piece, lane);
    for (const item of lake.items) items.push({ ...item, x: item.x + gate });
    name = piece.name;
    left = only ? 0 : left - piece.gates;
    lane = lake.lane;
    gate += lake.last + space;
  }
  const x1 = gate - space + SIZES.gap + 0.5 * speed;
  const end = speedAt(ctx.metres + x1) * 1.02;
  return { name, lead, lake: { x0: lead, x1 }, len: x1 + end * 2.8 + 1, items };
}
