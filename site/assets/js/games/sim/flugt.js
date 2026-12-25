import { STEP, cos, sin } from './core.js';
import {
  FLY,
  REACH,
  RUN,
  RUNNER,
  SIZES,
  ZONES,
  layLake,
  layRun,
  runAir,
  speedAt,
  zoneAt,
} from './flugt-pieces.js';

export { FLY, REACH, RUN, RUNNER, SIZES, ZONES };

export const INPUTS = { d: 0, e: 0, s: 0, t: 0, u: 0 };

const TAU = 6.283185307179586,
  HALF = RUNNER.w / 2,
  NEAR = 0.22,
  FREEZE = 22,
  TIP = 0.15,
  SHRINK = 0.1,
  TOP_SPEED_TICKS = 120 * 240,
  BAT_HALF = [(SIZES.bat[0] / 2) * 0.8, (SIZES.bat[1] / 2) * 0.8],
  LANTERN_HALF = (SIZES.lantern / 2) * 0.8,
  SLICE_HALF = SIZES.slice / 2,
  GROWN = [HALF * 1.2 + SLICE_HALF, (RUNNER.h / 2) * 1.2 + SLICE_HALF];

export function batAt(item, tick) {
  const moved = item.t0 < 0 ? 0 : (tick - item.t0) * STEP * item.vx;
  return {
    x: item.x - moved,
    y: item.y + item.amp * sin((TAU * tick * STEP) / item.period + item.phase),
  };
}

export function lanternAt(item, tick) {
  const angle = item.amp * sin((TAU * tick * STEP) / item.period + item.phase);
  return { x: item.x + item.len * sin(angle), y: item.top - item.len * cos(angle), angle };
}

function draw(game) {
  game.rng = (game.rng + 0x6d2b79f5) | 0;
  let t = Math.imul(game.rng ^ (game.rng >>> 15), 1 | game.rng);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

function copy(value) {
  if (Array.isArray(value)) return value.map(copy);
  if (value === null || typeof value !== 'object') return value;
  const out = {};
  for (const key in value) out[key] = copy(value[key]);
  return out;
}

function boxGap(game, left, right, bottom, top) {
  const l = game.x - HALF,
    r = game.x + HALF,
    b = game.y,
    t = game.y + RUNNER.h;
  if (left < r && right > l && bottom < t && top > b) return -1;
  const dx = Math.max(left - r, l - right, 0),
    dy = Math.max(bottom - t, b - top, 0);
  return Math.sqrt(dx * dx + dy * dy);
}

function reachOf(item, tick) {
  if (item.k === 'bat') {
    const p = batAt(item, tick);
    return [p.x - BAT_HALF[0], p.x + BAT_HALF[0], p.y];
  }
  if (item.k === 'lantern') {
    const p = lanternAt(item, tick);
    return [p.x - LANTERN_HALF, p.x + LANTERN_HALF, p.y];
  }
  const margin = item.w * SHRINK;
  return [item.x + margin, item.x + item.w - margin, 0];
}

function clearance(game, item, edges) {
  const [left, right, y] = edges;
  if (item.k === 'rock') return boxGap(game, left, right, -1, item.h * (1 - 2 * SHRINK));
  if (item.k === 'bat') return boxGap(game, left, right, y - BAT_HALF[1], y + BAT_HALF[1]);
  if (item.k === 'lantern') return boxGap(game, left, right, y - LANTERN_HALF, y + LANTERN_HALF);
  return Math.min(
    boxGap(game, left, right, REACH.floor, item.lo - TIP),
    boxGap(game, left, right, item.hi + TIP, REACH.roof + 1),
  );
}

const farEnd = (item, tick) =>
  item.k === 'bat'
    ? batAt(item, tick).x + 1
    : item.k === 'lantern'
      ? item.x + item.len + 1
      : item.k === 'slice'
        ? item.x + 1
        : item.x + item.w;

const pitUnder = game => {
  for (const item of game.items)
    if (
      item.k === 'pit' &&
      game.x > item.x + item.w * SHRINK &&
      game.x < item.x + item.w * (1 - SHRINK)
    )
      return item;
  return null;
};

const lakeUnder = game => {
  for (const lake of game.lakes) if (game.x >= lake.x0 && game.x <= lake.x1) return lake;
  return null;
};

function attach(game, emit) {
  const crash = cause => {
    game.over = true;
    game.crash = { cause, tick: game.tick };
    game.fall = {
      vx: game.speed * 0.35,
      bounced: false,
      sink: cause === 'pit' || cause === 'fondue',
    };
    emit('crash', cause);
    emit('end');
  };

  const land = () => {
    const impact = Math.min(1, Math.max(0, -game.vy / 20));
    game.y = 0;
    game.vy = 0;
    game.grounded = true;
    game.mode = 'run';
    game.shore = false;
    emit('land', impact);
  };

  const lay = () => {
    const gen = game.gen,
      metres = gen.at - game.start,
      zone = zoneAt(metres),
      ctx = {
        speed: speedAt(metres),
        zone,
        metres,
        lakes: gen.lakes,
        last: gen.last,
        random: () => draw(game),
      },
      lake = gen.at >= gen.until,
      out = lake ? layLake(ctx) : layRun(ctx),
      base = gen.at + (lake ? 0 : out.lead);
    for (const item of out.items) {
      const placed = { id: game.next++, ...item, x: item.x + base };
      if (item.k !== 'slice' && item.k !== 'pit') placed.close = 9;
      game.queue.push(placed);
    }
    game.queue.sort((a, b) => a.x - b.x);
    if (lake) {
      game.lakes.push({ x0: base + out.lake.x0, x1: base + out.lake.x1 });
      gen.lakes++;
      gen.until = base + out.len + 150 + draw(game) * 100;
    }
    gen.last = out.name;
    gen.at = base + out.len;
  };

  const world = () => {
    while (game.gen.at < game.x + 30) lay();
    while (game.queue.length && game.queue[0].x < game.x + 24) game.items.push(game.queue.shift());
    if (game.tick % 24 === 0) {
      const behind = game.x - 6;
      game.items = game.items.filter(item => farEnd(item, game.tick) >= behind);
      game.lakes = game.lakes.filter(lake => lake.x1 >= behind);
    }
  };

  const run = () => {
    const before = game.y;
    if (game.grounded && pitUnder(game)) {
      game.grounded = false;
      game.edge = RUN.coyote;
    }
    if ((game.grounded || game.edge > 0) && game.buffer > 0) {
      game.vy = RUN.jump;
      game.rise = 0;
      game.grounded = false;
      game.edge = 0;
      game.buffer = 0;
      emit('jump');
    } else if (game.edge > 0) {
      game.edge--;
      return;
    }
    if (game.grounded) return;
    runAir(game, game.held, game.dive);
    if (game.y > 0 || game.vy > 0) return;
    const pit = pitUnder(game);
    if (pit) {
      if (game.y <= -RUN.pit) crash('pit');
    } else if (before >= 0 || game.y > -0.3) land();
    else crash('pit');
  };

  const fly = () => {
    if (!game.shore && game.buffer > 0) {
      game.vy = Math.max(game.vy, FLY.puff);
      game.buffer = 0;
      emit('puff');
    }
    game.vy = Math.max(-FLY.fall, game.vy - FLY.gravity * (game.dive ? FLY.dive : 1) * STEP);
    game.y += game.vy * STEP;
    if (game.y + RUNNER.h > FLY.roof) {
      game.y = FLY.roof - RUNNER.h;
      game.vy = Math.min(game.vy, 0);
    }
    if (!game.shore && game.x > game.shoreAt) {
      game.shore = true;
      emit('shore');
    }
    if (game.shore) {
      if (game.y <= 0) land();
    } else if (game.y <= FLY.fondue && game.vy <= 0) crash('fondue');
  };

  const touch = () => {
    const tick = game.tick;
    for (const item of game.items) {
      if (item.k === 'bat' && item.t0 < 0 && item.x - game.x < 12) item.t0 = tick;
      if (item.k === 'pit' || item.x - game.x > 8) continue;
      if (item.k === 'slice') {
        if (item.taken || item.missed) continue;
        if (
          Math.abs(item.x - game.x) <= GROWN[0] &&
          Math.abs(item.y - game.y - RUNNER.h / 2) <= GROWN[1]
        ) {
          item.taken = true;
          game.slices++;
          game.streak++;
          emit('slice', item.x, item.y, game.streak);
        } else if (item.x < game.x - GROWN[0]) {
          item.missed = true;
          game.streak = 0;
        }
        continue;
      }
      if (item.close < 0) continue;
      const edges = reachOf(item, tick);
      if (edges[0] - game.x > 3) continue;
      const gap = clearance(game, item, edges);
      if (gap < 0) return crash(item.k);
      if (gap < item.close) item.close = gap;
      if (edges[1] < game.x - HALF) {
        if (item.close < NEAR) {
          game.slices++;
          emit('near', game.x, game.y);
        }
        item.close = -1;
      }
    }
  };

  const tumble = () => {
    const since = game.tick - game.crash.tick,
      fall = game.fall;
    if (since <= FREEZE) return;
    if (fall.sink) {
      game.x += fall.vx * 0.2 * STEP;
      game.y = Math.max(REACH.floor, game.y - 0.9 * STEP);
      return;
    }
    if (since === FREEZE + 1) game.vy = Math.max(game.vy, 3.5);
    game.x += fall.vx * STEP;
    game.vy = Math.max(-14, game.vy - 40 * STEP);
    game.y += game.vy * STEP;
    const wet = lakeUnder(game) || pitUnder(game);
    if (wet && game.y <= (game.mode === 'fly' ? FLY.fondue : 0)) fall.sink = true;
    else if (game.y <= 0) {
      game.y = 0;
      if (!fall.bounced && game.vy < -2) {
        game.vy = -game.vy * 0.35;
        fall.bounced = true;
        fall.vx *= 0.6;
      } else {
        game.vy = 0;
        fall.vx = Math.max(0, fall.vx - 10 * STEP);
      }
    }
  };

  const step = () => {
    game.tick++;
    if (game.over) return tumble();
    game.speed = 7 + 7 * Math.min(1, game.tick / TOP_SPEED_TICKS);
    world();
    game.x += game.speed * STEP;
    if (game.mode === 'run') {
      const lake = lakeUnder(game);
      if (lake) {
        game.mode = 'fly';
        game.grounded = false;
        game.edge = 0;
        game.shore = false;
        game.shoreAt = lake.x1;
        game.vy = Math.max(game.vy, FLY.geyser);
        game.buffer = 0;
        emit('geyser');
      }
    }
    if (game.mode === 'run') run();
    else fly();
    if (game.buffer > 0) game.buffer--;
    if (game.over) return;
    game.score = Math.floor(game.x - game.start);
    if (game.zone < 3 && game.score >= ZONES[game.zone + 1]) emit('zone', ++game.zone);
    touch();
  };

  const input = code => {
    if (game.over) return;
    if (code === 'd') {
      game.held = true;
      game.buffer = RUN.buffer;
    } else if (code === 'e') game.held = false;
    else if (code === 's') game.dive = true;
    else if (code === 't') game.dive = false;
    else if (code === 'u') game.held = game.dive = false;
  };

  Object.defineProperty(game, 'step', { value: step });
  Object.defineProperty(game, 'input', { value: input });
  return game;
}

export function create({ seed }, emit = () => {}) {
  return attach(
    {
      tick: 0,
      over: false,
      score: 0,
      x: 0,
      y: 0,
      vy: 0,
      speed: 7,
      mode: 'run',
      grounded: true,
      held: false,
      dive: false,
      zone: 0,
      slices: 0,
      streak: 0,
      crash: null,
      start: 0,
      items: [],
      lakes: [],
      rng: seed >>> 0,
      rise: 0,
      buffer: 0,
      edge: 0,
      shore: false,
      shoreAt: 0,
      fall: null,
      next: 1,
      queue: [],
      gen: { at: 4, until: 140, lakes: 0, last: '' },
    },
    emit,
  );
}

export const fork = (game, emit = () => {}) => attach(copy(game), emit);
