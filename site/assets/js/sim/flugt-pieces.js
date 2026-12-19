import { STEP } from './core.js';

export const RUNNER = { w: 0.56, h: 0.82 },
  REACH = { ahead: 9, behind: 2, roof: 11, floor: -1.5 },
  ZONES = [0, 400, 900, 1500],
  SIZES = {
    small: [0.7, 0.6],
    wide: [1.5, 0.6],
    tall: [0.7, 1.5],
    bat: [0.8, 0.45],
    gap: 1.1,
    lantern: 0.7,
    slice: 0.5,
  },
  RUN = { jump: 15.3, rise: 45, fall: 72, cap: 5, hold: 14, buffer: 29, coyote: 19, pit: 0.9 },
  FLY = { geyser: 12.5, puff: 8.5, gravity: 30, fall: 11, dive: 1.8, roof: 10.4, fondue: 0.15 };

const OPENING = [3.4, 3.2, 2.95, 2.7],
  SPACING = [1.45, 1.3, 1.2, 1.1],
  BREATHER = [1.2, 1, 0.8, 0.6],
  GATES = [
    [5, 6],
    [5, 7],
    [6, 8],
    [7, 9],
  ],
  ROCKS = { S: SIZES.small, W: SIZES.wide, T: SIZES.tall },
  PITS = { p: [0.35, 0.55], p1: [0.35, 0.5], p2: [0.5, 0.65], p3: [0.65, 0.75] },
  OPENER = ['sten', 'bred', 'par', 'skiver', 'hoj-skive'],
  OPENER_BREATHER = 1.6,
  ACCEL = 7 / 120,
  TAU = 6.283185307179586;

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

export const speedAt = metres => Math.min(14, Math.sqrt(49 + 2 * ACCEL * Math.max(0, metres)));

export const zoneAt = metres =>
  metres >= ZONES[3] ? 3 : metres >= ZONES[2] ? 2 : metres >= ZONES[1] ? 1 : 0;

export function runAir(body, held, dive) {
  body.rise++;
  if (dive && body.vy > 0) body.vy = 0;
  if (!held && body.rise > RUN.hold && body.vy > RUN.cap) body.vy = RUN.cap;
  body.vy -= (body.vy > 0 ? RUN.rise : RUN.fall) * (dive ? 2 : 1) * STEP;
  body.y += body.vy * STEP;
}

function flightOf(hold) {
  const body = { y: 0, vy: RUN.jump, rise: 0 },
    points = [];
  for (let i = 1; body.y >= 0 && i < 400; i++) {
    runAir(body, i <= hold, false);
    if (body.y > 0) points.push([i * STEP, body.y]);
  }
  let top = 0;
  for (let i = 1; i < points.length; i++) if (points[i][1] > points[top][1]) top = i;
  return { points, top, air: (points.length + 1) * STEP };
}

const FLIGHTS = { tap: flightOf(14), mid: flightOf(29), full: flightOf(120) };

const climb = time => Math.max(0, 4.5 * (time - 0.1)),
  sink = time => (time < 0.5 ? Math.max(0, 15 * time * time - 4 * time) : 1.75 + 11 * (time - 0.5));

function kit(ctx) {
  const { random, speed } = ctx,
    between = (min, max) => min + random() * (max - min),
    full = FLIGHTS.full.air * speed,
    slice = (x, y) => ({ k: 'slice', x, y, taken: false, missed: false });
  return {
    speed,
    between,
    full,
    slice,
    after: extra => full + speed * (0.45 + extra * random()),
    bat(meet, y) {
      const vx = between(1, ctx.lake ? 2 : 3);
      return {
        k: 'bat',
        x: meet + (12 * vx) / (speed + vx),
        y,
        vx,
        amp: between(0.05, 0.1),
        period: between(0.5, 0.9),
        phase: between(0, TAU),
        t0: -1,
      };
    },
    hop(apex, kind, count, lift) {
      const { points, top } = FLIGHTS[kind],
        spread = Math.floor(points.length * (count > 2 ? 0.26 : 0.17)),
        offsets = [[0], [-spread, spread], [-spread, 0, spread]][count - 1];
      return offsets.map(offset => {
        const point = points[Math.max(0, Math.min(points.length - 1, top + offset))];
        return slice(apex + (point[0] - points[top][0]) * speed, point[1] + RUNNER.h / 2 + lift);
      });
    },
  };
}

function buildRun(t, plan) {
  const items = [];
  let x = 0,
    from = 0;
  for (const token of plan.split(' ')) {
    const middle = (from + x) / 2;
    if (ROCKS[token]) {
      items.push({ k: 'rock', x, w: ROCKS[token][0], h: ROCKS[token][1] });
      x += ROCKS[token][0];
    } else if (PITS[token]) {
      const w = t.full * t.between(...PITS[token]);
      items.push({ k: 'pit', x, w });
      x += w;
    } else if (token === 'B' || token === 'H') {
      const bottom = token === 'B' ? 0.45 : t.between(1.3, 1.6);
      items.push(t.bat(x + 0.4, bottom + SIZES.bat[1] / 2));
      x += 0.8;
    } else if (token === '_' || token === '-') {
      x += t.after(token === '_' ? 0.3 : 0.2);
      from = x;
    } else if (token[0] === '^') {
      const [, kind, count, lift] = token.match(/\^([a-z]+)(\d)(\+?)/);
      items.push(...t.hop(middle, kind, +count, lift ? 0.35 : 0));
    } else if (token === 'o') items.push(t.slice(middle, RUNNER.h / 2));
    else if (token === '*') {
      items.push(...t.hop(t.full * 0.6, 'full', 3, 0));
      x += t.full;
    }
  }
  return { len: x + t.full, items };
}

function lakeKit(ctx, zone) {
  const t = kit({ ...ctx, lake: true }),
    opening = OPENING[zone];
  t.opening = opening;
  t.space = SPACING[zone] * t.speed;
  t.gap = (x, c) => ({ k: 'gap', x, w: SIZES.gap, lo: c - opening / 2, hi: c + opening / 2 });
  t.next = (from, dist, bias) => {
    if (ctx.easy) return Math.max(3.6, Math.min(5.2, from + t.between(-0.6, 0.6)));
    const time = Math.min(
      (dist - SIZES.gap * 0.8 - RUNNER.w) / t.speed,
      (REACH.ahead - 0.25 * t.speed) / t.speed,
    );
    if (time <= 0) return from;
    let lo = Math.max(2.5, from - (sink(time) * 2) / 3),
      hi = Math.min(8.5, from + (climb(time) * 2) / 3);
    if (bias > 0) lo = Math.max(lo, Math.min(hi, from));
    if (bias < 0) hi = Math.min(hi, Math.max(lo, from));
    return t.between(lo, hi);
  };
  return t;
}

function buildLake(t, plan, lane) {
  const items = [],
    space = t.space * (plan.easy ? 1.15 : 1),
    half = t.opening / 2,
    mid = SIZES.gap / 2;
  let x = -space,
    c = lane,
    first = true;
  for (const token of plan.plan.split(' ')) {
    const gate = 'GdFL'.includes(token[0]);
    if (gate && !first) {
      const dist = token === 'd' ? space * 0.8 : space,
        bias =
          token[1] === '+' ? 1 : token[1] === '-' ? -1 : token[1] === '~' ? (c > 5.5 ? -1 : 1) : 0;
      x += dist;
      if (token[0] !== 'L') c = t.next(c, dist, bias);
    } else if (gate) x = 0;
    if (gate) first = false;
    if (token[0] === 'G' || token === 'd') items.push(t.gap(x, c));
    else if (token === 'g') items.push(t.gap((x += SIZES.gap), c));
    else if (token[0] === 'F') {
      const below = c - half - 0.12,
        above = c + half + 0.12;
      if (below > 0.7) items.push(t.bat(x + mid, below));
      if (above < 10.1) items.push(t.bat(x + mid, above));
      if (token === 'F3' && above + 1 < 10.1) items.push(t.bat(x + mid, above + 1));
      else if (token === 'F3' && below - 1 > 0.7) items.push(t.bat(x + mid, below - 1));
    } else if (token[0] === 'L') {
      const bottom = token === 'Lo' ? c + 0.25 : c + half - 0.5;
      items.push({
        k: 'lantern',
        x: x + mid,
        top: REACH.roof,
        len: REACH.roof - bottom - SIZES.lantern / 2,
        amp: t.between(0.3, token === 'Lo' ? 0.55 : 0.5),
        period: t.between(1.6, 2.4),
        phase: t.between(0, TAU),
      });
    } else if (token === 's') items.push(t.slice(x + mid, c));
    else if (token === 'r')
      items.push(t.slice(x + mid, c + (t.between(0, 1) < 0.5 ? 1 : -1) * (half - 0.55)));
    else if (token === 'h' || token === 'l')
      items.push(t.slice(x + mid, c + (token === 'h' ? 0.5 : -0.5)));
    else if (token === 'u') items.push(t.slice(x + mid, c - half + 0.55));
    else if (token === 't') items.push(t.slice(x, c));
  }
  return { items, last: x, lane: c };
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

export function layRun(ctx, only) {
  const open = RUN_PIECES.filter(p =>
      only
        ? p.name === only
        : p.zone <= ctx.zone && p.name !== ctx.last && (ctx.lakes > 0 || OPENER.includes(p.name)),
    ),
    piece = pickWeighted(ctx.random, open, p => (p.zone === ctx.zone && ctx.zone > 0 ? 3 : 1)),
    out = buildRun(kit(ctx), piece.plan),
    breather = ctx.lakes > 0 ? BREATHER[ctx.zone] : OPENER_BREATHER;
  return { name: piece.name, lead: breather * ctx.speed, len: out.len, items: out.items };
}

export function layLake(ctx, only) {
  const speed = ctx.speed,
    lead = Math.max(BREATHER[ctx.zone], 1) * speed,
    items = [],
    [few, many] = GATES[ctx.zone],
    first = ctx.lakes === 0 && !only;
  let left = first ? 3 : Math.floor(ctx.random() * (many - few + 1)) + few,
    gate = lead + 1.4 * speed,
    c = 3.6 + ctx.random() * 1.4,
    space = 0,
    name = '';
  while (left > 0) {
    const t = lakeKit({ ...ctx, speed: speedAt(ctx.metres + gate), easy: first }, ctx.zone),
      open = first
        ? [FIRST_LAKE]
        : LAKE_PIECES.filter(p =>
            only ? p.name === only : p.zone <= ctx.zone && p.lake <= ctx.lakes && p.gates <= left,
          ),
      piece = pickWeighted(ctx.random, open, p => (p.zone === ctx.zone && ctx.zone > 1 ? 2 : 1)),
      head = piece.plan.split(' ')[0],
      bias = head[1] === '+' ? 1 : head[1] === '-' ? -1 : 0;
    space = t.space;
    if (name) {
      const from = c;
      c = t.next(c, space, bias);
      items.push(t.slice(gate - space / 2 + SIZES.gap / 2, (from + c) / 2));
    }
    const out = buildLake(t, piece, c);
    for (const item of out.items) items.push({ ...item, x: item.x + gate });
    name = piece.name;
    left = only ? 0 : left - piece.gates;
    c = out.lane;
    gate += out.last + space;
  }
  const x1 = gate - space + SIZES.gap + 0.5 * speed,
    end = speedAt(ctx.metres + x1) * 1.02;
  return { name, lead, lake: { x0: lead, x1 }, len: x1 + end * 2.8 + 1, items };
}
