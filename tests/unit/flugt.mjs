import { spawn } from 'node:child_process';
import { cpus } from 'node:os';
import { fileURLToPath } from 'node:url';
import { createRandom, createRecorder, replay } from '../../site/assets/js/games/sim/core.js';
import {
  PIECE_LIST,
  layLake,
  layRun,
  speedAt,
} from '../../site/assets/js/games/sim/flugt-pieces.js';
import * as sim from '../../site/assets/js/games/sim/flugt.js';
import { createBot, createCasualBot } from '../support/flugt-bot.mjs';

const self = fileURLToPath(import.meta.url),
  ZONE_SPEEDS = [
    [7, speedAt(400)],
    [speedAt(400), speedAt(900)],
    [speedAt(900), 14],
    [14, 14],
  ],
  seedOf = n => (0x9e3779b9 * (n + 1) + 0x51ed27) >>> 0;

function drive(game, bot, stop) {
  while (!game.over && !stop(game)) {
    for (const code of bot.decide(game)) game.input(code);
    game.step();
  }
  return game;
}

const fineBots = () => [
  createBot(sim, {
    every: 1,
    horizon: 480,
    holds: [6, 14, 20, 29, 40, 56, 80, 120],
    offsets: [0, 0.4, -0.4, 0.8, -0.8, 1.3, -1.3],
  }),
  createBot(sim, { every: 2, horizon: 360 }),
  createBot(sim, {
    every: 1,
    horizon: 600,
    holds: [14, 29, 48, 72, 120],
    offsets: [0, 0.6, -0.6, 1.2, -1.2, 1.8, -1.8],
  }),
];

function survivable(snapshots, deathTick) {
  for (const back of [480, 360, 240, 120])
    for (const bot of fineBots()) {
      const from = snapshots.find(s => s.tick >= deathTick - back);
      if (!from) continue;
      const game = drive(sim.fork(from), bot, g => g.tick >= deathTick + 240);
      if (!game.over) return true;
    }
  return false;
}

function lookaheadRun(seed, goal) {
  const events = { near: 0, slice: 0, zones: [], free: 99, firstLake: 0, firstThing: 0 };
  let game,
    ashore = false;
  game = sim.create({ seed }, (name, value) => {
    if (name === 'shore') ashore = true;
    if (name === 'land' && ashore) {
      ashore = false;
      for (const item of [...game.items, ...game.queue]) {
        if (item.k === 'slice' || item.x < game.x) continue;
        const closing = game.speed + (item.k === 'bat' ? item.vx : 0);
        events.free = Math.min(events.free, (item.x - game.x - sim.RUNNER.w) / closing);
      }
    }
    if (name === 'near') events.near++;
    if (name === 'slice') events.slice++;
    if (name === 'zone') events.zones.push([value, game.score]);
  });
  const bot = createBot(sim),
    snapshots = [];
  while (!game.over && game.score < goal) {
    if (!events.firstLake && game.lakes.length) events.firstLake = Math.round(game.lakes[0].x0);
    if (!events.firstThing && game.items.some(i => i.k !== 'slice'))
      events.firstThing = Math.min(...game.items.filter(i => i.k !== 'slice').map(i => i.x)) / 7;
    if (game.tick % 24 === 0) {
      snapshots.push(sim.fork(game));
      if (snapshots.length > 30) snapshots.shift();
    }
    for (const code of bot.decide(game)) game.input(code);
    game.step();
  }
  const out = { seed, score: game.score, slices: game.slices, ...events, over: game.over };
  if (game.over) {
    out.cause = game.crash.cause;
    out.at = Math.round(game.x * 10) / 10;
    out.fair = survivable(snapshots, game.crash.tick);
  }
  return out;
}

function pieceTrial(piece, zone, speed, seed) {
  const game = sim.create({ seed }),
    random = createRandom(seed ^ 0x2545f491);
  game.tick = Math.round(((speed - 7) / 7) * 28800);
  game.speed = speed;
  game.gen.at = 1e9;
  const ctx = { speed, zone, metres: 0, lakes: 5, last: '', random },
    out = piece.kind === 'run' ? layRun(ctx, piece.name) : layLake(ctx, piece.name),
    base = game.x + (piece.kind === 'run' ? 10 : 2);
  for (const item of out.items) {
    const placed = { id: game.next++, ...item, x: item.x + base };
    if (item.k !== 'slice' && item.k !== 'pit') placed.close = 9;
    game.queue.push(placed);
  }
  game.queue.sort((a, b) => a.x - b.x);
  if (out.lake) game.lakes.push({ x0: base + out.lake.x0, x1: base + out.lake.x1 });
  const end = base + out.len;
  drive(game, createBot(sim), g => g.x > end && g.grounded);
  if (!game.over) return null;
  return { cause: game.crash.cause, at: Math.round((game.x - base) * 100) / 100 };
}

function worker(job) {
  if (job.type === 'run') return job.seeds.map(seed => lookaheadRun(seed, job.goal));
  if (job.type === 'piece') {
    const piece = PIECE_LIST.find(p => p.name === job.name),
      fails = [];
    for (let s = 0; s < job.seeds; s++) {
      const fail = pieceTrial(piece, job.zone, job.speed, seedOf(s + 100));
      if (fail) fails.push({ seed: s, ...fail });
    }
    return { name: job.name, zone: job.zone, speed: job.speed, fails };
  }
  if (job.type === 'casual')
    return job.seeds.map(seed => {
      const game = sim.create({ seed }),
        bot = createCasualBot(sim, seed ^ 0x6b43a9b5);
      drive(game, bot, g => g.tick > 240 * 900);
      return { score: game.score, slices: game.slices, cause: game.crash && game.crash.cause };
    });
  if (job.type === 'every')
    return job.seeds.map(seed => {
      const game = sim.create({ seed });
      drive(game, createBot(sim), g => g.score >= 1300);
      drive(game, createBot(sim, { every: job.every }), g => g.score >= 2300);
      return game.over ? game.score : 2300;
    });
  throw new Error('job');
}

if (process.argv[2] === 'worker') {
  const parts = [];
  for await (const part of process.stdin) parts.push(part);
  process.stdout.write(JSON.stringify(worker(JSON.parse(Buffer.concat(parts)))));
  process.exit(0);
}

function pool(jobs) {
  const results = new Array(jobs.length);
  let next = 0;
  const lane = async () => {
    while (next < jobs.length) {
      const index = next++;
      results[index] = await new Promise((resolve, reject) => {
        const child = spawn(process.execPath, [self, 'worker']),
          out = [];
        child.stdout.on('data', part => out.push(part));
        child.stderr.on('data', part => process.stderr.write(part));
        child.on('close', code =>
          code ? reject(new Error(`worker ${code}`)) : resolve(JSON.parse(Buffer.concat(out))),
        );
        child.stdin.end(JSON.stringify(jobs[index]));
      });
    }
  };
  return Promise.all(Array.from({ length: Math.max(2, cpus().length - 2) }, lane)).then(
    () => results,
  );
}

let failures = 0;
const check = (ok, label) => {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${label}`);
  if (!ok) failures++;
};
const median = list => [...list].sort((a, b) => a - b)[list.length >> 1];
const only = process.env.ONLY ? process.env.ONLY.split(',') : null,
  wants = part => !only || only.includes(part);

function flight(speed, hold) {
  const game = sim.create({ seed: 1 });
  game.tick = Math.round(((speed - 7) / 7) * 28800);
  game.gen.at = 1e9;
  game.input('d');
  let top = 0,
    ticks = 0;
  const x0 = game.x;
  do {
    if (ticks === hold) game.input('e');
    game.step();
    ticks++;
    top = Math.max(top, game.y);
  } while (!game.grounded && ticks < 1000);
  return { apex: top, air: (ticks - 1) / 240, length: game.x - x0 - game.speed / 240 };
}

if (wants('physics')) {
  const rows = [];
  for (const speed of [7, 10.5, 14])
    for (const [label, hold] of [
      ['tap 60 ms', 14],
      ['press 120 ms', 29],
      ['full hold', 400],
    ]) {
      const f = flight(speed, hold);
      rows.push(
        `${label} at ${speed}: apex ${f.apex.toFixed(2)}, air ${f.air.toFixed(3)} s, length ${f.length.toFixed(2)}`,
      );
      if (hold === 14)
        check(f.apex >= 0.9 && f.apex <= 1.4, `tap apex ${f.apex.toFixed(2)} at ${speed}`);
      if (hold === 400)
        check(f.apex >= 2.4 && f.apex <= 2.8, `full hold apex ${f.apex.toFixed(2)} at ${speed}`);
    }
  for (const row of rows) console.log(`     ${row}`);
  const game = sim.create({ seed: 3 });
  game.gen.at = 1e9;
  game.lakes.push({ x0: 1, x1: 400 });
  let peak = 0;
  while (game.mode === 'run') game.step();
  const geyserAt = game.y;
  while (game.vy > 0) game.step();
  const geyserRise = game.y - geyserAt;
  while (game.vy > -3) game.step();
  const from = game.y;
  game.input('d');
  game.input('e');
  game.step();
  const puffSpeed = game.vy;
  while (game.vy > 0) {
    game.step();
    peak = game.y;
  }
  console.log(
    `     geyser rise ${geyserRise.toFixed(2)}, puff speed ${puffSpeed}, puff rise ${(peak - from).toFixed(2)}`,
  );
  check(
    Math.abs(puffSpeed + sim.FLY.gravity / 240 - sim.FLY.puff) < 1e-9 &&
      peak - from > 1 &&
      peak - from < 1.4,
    'one puff rises about 1.2',
  );
}

if (wants('same')) {
  const play = (seed, head, inputs) => {
    const recorder = createRecorder(sim, { seed, ...head }),
      random = createRandom(seed ^ 77),
      chunks = [];
    while (!recorder.game.over && recorder.tick < 240 * 600) {
      if (inputs && random() < 0.02) recorder.queue(['d', 'e', 's', 't', 'u'][(random() * 5) | 0]);
      recorder.step();
      if (recorder.due() || recorder.game.over) chunks.push(recorder.take());
    }
    return { recorder, chunks, print: JSON.stringify(recorder.game) };
  };
  const a = play(11, { w: 390, h: 844, top: 64 }, true),
    b = play(11, { w: 2560, h: 1440, top: 0 }, true);
  check(a.print === b.print, 'same seed and inputs with other w and h: equal field by field');
  check(play(11, {}, true).print === a.print, 'same seed and inputs twice: same final state');
  const again = replay(sim, { seed: 11, w: 390, h: 844, top: 64 }, a.chunks);
  check(
    again.score === a.recorder.game.score && again.end === a.recorder.tick,
    `replay gives score ${again.score} and end tick ${again.end} as play`,
  );
  check(JSON.stringify(again.game) === a.print, 'replay gives the full final state');
  const idle = sim.create({ seed: 5 });
  while (!idle.over) idle.step();
  const first = idle.items.filter(i => i.k !== 'slice').sort((p, q) => p.x - q.x)[0];
  check(
    idle.crash.cause === 'rock' && Math.abs(first.x - idle.x) < 1,
    `no input ends at the first obstacle (${idle.score} m, ${idle.crash.cause})`,
  );
  const base = sim.create({ seed: 21 }),
    bot = createBot(sim);
  drive(base, bot, g => g.score > 300);
  const twin = sim.fork(base);
  for (let i = 0; i < 1000; i++) {
    base.step();
    twin.step();
  }
  check(JSON.stringify(base) === JSON.stringify(twin), 'fork gives the same future 1000 ticks on');
  const recorder = createRecorder(sim, { seed: 31 }),
    looker = createBot(sim),
    chunks = [];
  while (!recorder.game.over) {
    if (recorder.game.score < 2500)
      for (const code of looker.decide(recorder.game)) recorder.queue(code);
    recorder.step();
    if (recorder.due() || recorder.game.over) chunks.push(recorder.take());
  }
  const started = performance.now(),
    long = replay(sim, { seed: 31 }, chunks),
    rate = long.end / ((performance.now() - started) / 1000);
  check(
    rate > 200000,
    `replay speed ${Math.round(rate)} ticks a second over ${long.end} ticks (${long.score} m)`,
  );
  check(
    JSON.stringify(long.game) === JSON.stringify(recorder.game) &&
      long.score === recorder.game.score,
    'a long bot run replays to the same state',
  );
}

if (wants('pieces')) {
  const jobs = [];
  for (const piece of PIECE_LIST)
    for (let zone = piece.zone; zone < 4; zone++) {
      const speeds = [...new Set(ZONE_SPEEDS[zone])];
      for (const speed of speeds) {
        if (piece.kind === 'run' && jobs.some(j => j.name === piece.name && j.speed === speed))
          continue;
        jobs.push({ type: 'piece', name: piece.name, zone, speed, seeds: 20 });
      }
    }
  const results = await pool(jobs),
    bad = results.filter(r => r.fails.length);
  for (const r of bad)
    console.log(
      `     ${r.name} zone ${r.zone} speed ${r.speed.toFixed(2)}: ${r.fails.length} fails ${JSON.stringify(r.fails.slice(0, 3))}`,
    );
  check(
    !bad.length,
    `every piece at the low and high speed of its zones, 20 seeds each (${jobs.length} cases, ${PIECE_LIST.length} pieces)`,
  );
}

if (wants('runs')) {
  const seeds = Array.from({ length: 50 }, (_, i) => seedOf(i)),
    jobs = [];
  for (let i = 0; i < 50; i += 2)
    jobs.push({ type: 'run', seeds: seeds.slice(i, i + 2), goal: 1500 });
  const runs = (await pool(jobs)).flat(),
    reached = runs.filter(r => r.score >= 1500),
    deaths = runs.filter(r => r.over);
  for (const r of deaths)
    console.log(`     seed ${r.seed}: ${r.score} m, ${r.cause} at x ${r.at}, survivable ${r.fair}`);
  check(reached.length >= 45, `lookahead bot reaches 1500 m in ${reached.length} of 50 seeds`);
  check(
    deaths.every(r => r.fair),
    'every death was survivable with other presses',
  );
  const rates = runs.map(r => (r.slices * 100) / r.score);
  console.log(
    `     slices per 100 m: min ${Math.min(...rates).toFixed(1)}, median ${median(rates).toFixed(1)}, max ${Math.max(...rates).toFixed(1)}`,
  );
  check(median(rates) >= 6 && median(rates) <= 9, 'slices 6 to 9 per 100 m for the lookahead bot');
  const zoned = reached.every(
    r =>
      r.zones.length === 3 &&
      r.zones.every(([zone, metres], i) => zone === i + 1 && metres === sim.ZONES[i + 1]),
  );
  check(zoned, 'a zone event at each border, on the metre');
  globalThis.nearCount = runs.reduce((sum, r) => sum + r.near, 0);
  const free = Math.min(...runs.map(r => r.free)),
    lakes = runs.map(r => r.firstLake),
    empty = Math.min(...runs.map(r => r.firstThing));
  check(
    free >= 1.5,
    `nothing in the way for ${free.toFixed(2)} s at least after each lake landing`,
  );
  check(
    Math.min(...lakes) >= 140 && Math.max(...lakes) <= 200,
    `first lake from ${Math.min(...lakes)} to ${Math.max(...lakes)} m`,
  );
  check(empty >= 2, `the first ${empty.toFixed(2)} s are empty`);
}

if (wants('judge')) {
  const judged = trap => {
    const game = sim.create({ seed: seedOf(77) }),
      bot = createCasualBot(sim, 5, { scatter: 0.2, slip: 0.3 }),
      snapshots = [];
    if (trap) {
      game.gen.at = 1e9;
      game.queue.push({ id: 9999, k: 'pit', x: 30, w: 21 });
    }
    while (!game.over) {
      if (game.tick % 24 === 0) snapshots.push(sim.fork(game));
      for (const code of bot.decide(game)) game.input(code);
      game.step();
    }
    return [game.crash.cause, survivable(snapshots.slice(-30), game.crash.tick)];
  };
  const [, mistake] = judged(false),
    [cause, trap] = judged(true);
  check(mistake, 'the unfair-spot search calls a casual mistake survivable');
  check(cause === 'pit' && !trap, 'the unfair-spot search calls a pit three jumps long unfair');
}

if (wants('casual')) {
  const jobs = [];
  for (let i = 0; i < 200; i += 10)
    jobs.push({
      type: 'casual',
      seeds: Array.from({ length: 10 }, (_, k) => seedOf(1000 + i + k)),
    });
  const runs = (await pool(jobs)).flat(),
    metres = median(runs.map(r => r.score)),
    slices = median(runs.map(r => r.slices));
  console.log(`     casual bot over 200 seeds: median ${metres} m, ${slices} slices`);
  check(
    metres >= 150 && metres <= 350 && slices >= 8 && slices <= 25,
    'casual median in 150 to 350 m and 8 to 25 slices',
  );
}

if (wants('near')) {
  let near = globalThis.nearCount || 0;
  for (let n = 0; n < 40 && !near; n++) {
    const game = sim.create({ seed: seedOf(500 + n) }, name => {
      if (name === 'near') near++;
    });
    drive(game, createCasualBot(sim, n), g => g.tick > 240 * 300);
  }
  check(near > 0, `near happens (${near})`);
}

if (process.env.FAR) {
  const jobs = [];
  for (let i = 0; i < 24; i += 2)
    jobs.push({ type: 'run', seeds: [seedOf(900 + i), seedOf(901 + i)], goal: +process.env.FAR });
  const runs = (await pool(jobs)).flat();
  for (const r of runs)
    console.log(
      `     seed ${r.seed}: ${r.score} m${r.over ? `, ${r.cause} at x ${r.at}, survivable ${r.fair}` : ''}`,
    );
  check(
    runs.every(r => !r.over || r.fair),
    `no unfair spot up to ${process.env.FAR} m`,
  );
}

if (process.env.EVERY) {
  for (const every of [4, 8, 12, 16, 24]) {
    const jobs = [];
    for (let i = 0; i < 12; i += 2)
      jobs.push({ type: 'every', every, seeds: [seedOf(700 + i), seedOf(701 + i)] });
    const scores = (await pool(jobs)).flat();
    console.log(
      `     ${240 / every} decisions a second from 1300 m to 2300 m: ${scores.filter(s => s >= 2300).length} of 12 alive (${scores.join(' ')})`,
    );
  }
}

console.log(failures ? `${failures} failures` : 'all flugt checks pass');
process.exit(failures ? 1 : 0);
