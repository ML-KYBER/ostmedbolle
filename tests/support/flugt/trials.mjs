import { cpus } from 'node:os';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { createRandom } from '../../../site/assets/js/games/sim/core.js';
import { PIECE_LIST, layLake, layRun } from '../../../site/assets/js/games/sim/flugt-pieces.js';
import * as sim from '../../../site/assets/js/games/sim/flugt.js';
import { createBot, createCasualBot } from './bot.mjs';

export const seedOf = n => (0x9e3779b9 * (n + 1) + 0x51ed27) >>> 0;

/** Lets a bot play until the game is over or `stop` says so. */
export function drive(game, bot, stop) {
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

/** Whether other presses in the last two seconds would have saved the runner. */
export function survivable(snapshots, deathTick) {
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
  let ashore = false;
  const game = sim.create({ seed }, (name, value) => {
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
  const bot = createBot(sim);
  const snapshots = [];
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
  const game = sim.create({ seed });
  const random = createRandom(seed ^ 0x2545f491);
  game.tick = Math.round(((speed - 7) / 7) * 28800);
  game.speed = speed;
  game.gen.at = 1e9;
  const ctx = { speed, zone, metres: 0, lakes: 5, last: '', random };
  const out = piece.kind === 'run' ? layRun(ctx, piece.name) : layLake(ctx, piece.name);
  const base = game.x + (piece.kind === 'run' ? 10 : 2);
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

const TRIALS = {
  run: ({ seeds, goal }) => seeds.map(seed => lookaheadRun(seed, goal)),
  piece({ name, zone, speed, seeds }) {
    const piece = PIECE_LIST.find(one => one.name === name);
    const tries = Array.from({ length: seeds }, (_, n) => [
      n,
      pieceTrial(piece, zone, speed, seedOf(n + 100)),
    ]);
    return {
      name,
      zone,
      speed,
      fails: tries.filter(([, fail]) => fail).map(([seed, fail]) => ({ seed, ...fail })),
    };
  },
  casual: ({ seeds }) =>
    seeds.map(seed => {
      const game = sim.create({ seed });
      drive(game, createCasualBot(sim, seed ^ 0x6b43a9b5), g => g.tick > 240 * 900);
      return { score: game.score, slices: game.slices };
    }),
  every: ({ seeds, every }) =>
    seeds.map(seed => {
      const game = sim.create({ seed });
      drive(game, createBot(sim), g => g.score >= 1300);
      drive(game, createBot(sim, { every }), g => g.score >= 2300);
      return game.over ? game.score : 2300;
    }),
};

if (!isMainThread) parentPort.postMessage(TRIALS[workerData.type](workerData));

const onItsOwnThread = job =>
  new Promise((resolve, reject) => {
    new Worker(import.meta.filename, { workerData: job })
      .once('message', resolve)
      .once('error', reject);
  });

/** Runs the jobs beside each other, on all cores but two, and gives the results in order. */
export const runTrials = async jobs => {
  const results = [];
  const waiting = [...jobs.entries()];
  const lane = async () => {
    while (waiting.length) {
      const [index, job] = waiting.shift();
      results[index] = await onItsOwnThread(job);
    }
  };
  await Promise.all(Array.from({ length: Math.max(2, cpus().length - 2) }, lane));
  return results;
};
