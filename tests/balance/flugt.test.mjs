import { PIECE_LIST } from '../../site/assets/js/games/sim/flugt-pieces.js';
import { speedAt } from '../../site/assets/js/games/sim/flugt-world.js';
import * as sim from '../../site/assets/js/games/sim/flugt.js';
import { createCasualBot } from '../support/flugt-bot.mjs';
import { runTrials, seedOf, survivable } from '../support/flugt-trials.mjs';
import { createSuite } from '../support/suite.mjs';

const { check, begin, finish } = createSuite();
const median = list => [...list].sort((a, b) => a - b)[list.length >> 1];
const ZONE_SPEEDS = [
  [7, speedAt(400)],
  [speedAt(400), speedAt(900)],
  [speedAt(900), 14],
  [14, 14],
];

{
  begin('the search for unfair spots');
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
  check('the unfair-spot search calls a casual mistake survivable', mistake);
  check('the unfair-spot search calls a pit three jumps long unfair', cause === 'pit' && !trap);
}

{
  begin('pieces');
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
  const results = await runTrials(jobs),
    bad = results.filter(r => r.fails.length);
  for (const r of bad)
    console.log(
      `     ${r.name} zone ${r.zone} speed ${r.speed.toFixed(2)}: ${r.fails.length} fails ${JSON.stringify(r.fails.slice(0, 3))}`,
    );
  check(
    `every piece at the low and high speed of its zones, 20 seeds each (${jobs.length} cases, ${PIECE_LIST.length} pieces)`,
    !bad.length,
  );
}

{
  begin('a careful player');
  const seeds = Array.from({ length: 50 }, (_, i) => seedOf(i)),
    jobs = [];
  for (let i = 0; i < 50; i += 2)
    jobs.push({ type: 'run', seeds: seeds.slice(i, i + 2), goal: 1500 });
  const runs = (await runTrials(jobs)).flat(),
    reached = runs.filter(r => r.score >= 1500),
    deaths = runs.filter(r => r.over);
  for (const r of deaths)
    console.log(`     seed ${r.seed}: ${r.score} m, ${r.cause} at x ${r.at}, survivable ${r.fair}`);
  check(`lookahead bot reaches 1500 m in ${reached.length} of 50 seeds`, reached.length >= 45);
  check(
    'every death was survivable with other presses',
    deaths.every(r => r.fair),
  );
  const rates = runs.map(r => (r.slices * 100) / r.score);
  console.log(
    `     slices per 100 m: min ${Math.min(...rates).toFixed(1)}, median ${median(rates).toFixed(1)}, max ${Math.max(...rates).toFixed(1)}`,
  );
  check('slices 6 to 9 per 100 m for the lookahead bot', median(rates) >= 6 && median(rates) <= 9);
  const zoned = reached.every(
    r =>
      r.zones.length === 3 &&
      r.zones.every(([zone, metres], i) => zone === i + 1 && metres === sim.ZONES[i + 1]),
  );
  check('a zone event at each border, on the metre', zoned);
  check(
    'near misses are noticed',
    runs.some(r => r.near > 0),
  );
  const free = Math.min(...runs.map(r => r.free)),
    lakes = runs.map(r => r.firstLake),
    empty = Math.min(...runs.map(r => r.firstThing));
  check(
    `nothing in the way for ${free.toFixed(2)} s at least after each lake landing`,
    free >= 1.5,
  );
  check(
    `first lake from ${Math.min(...lakes)} to ${Math.max(...lakes)} m`,
    Math.min(...lakes) >= 140 && Math.max(...lakes) <= 200,
  );
  check(`the first ${empty.toFixed(2)} s are empty`, empty >= 2);
}

{
  begin('a casual player');
  const jobs = [];
  for (let i = 0; i < 200; i += 10)
    jobs.push({
      type: 'casual',
      seeds: Array.from({ length: 10 }, (_, k) => seedOf(1000 + i + k)),
    });
  const runs = (await runTrials(jobs)).flat(),
    metres = median(runs.map(r => r.score)),
    slices = median(runs.map(r => r.slices));
  console.log(`     casual bot over 200 seeds: median ${metres} m, ${slices} slices`);
  check(
    'casual median in 150 to 350 m and 8 to 25 slices',
    metres >= 150 && metres <= 350 && slices >= 8 && slices <= 25,
  );
}

if (process.env.FAR) {
  const jobs = [];
  for (let i = 0; i < 24; i += 2)
    jobs.push({ type: 'run', seeds: [seedOf(900 + i), seedOf(901 + i)], goal: +process.env.FAR });
  const runs = (await runTrials(jobs)).flat();
  for (const r of runs)
    console.log(
      `     seed ${r.seed}: ${r.score} m${r.over ? `, ${r.cause} at x ${r.at}, survivable ${r.fair}` : ''}`,
    );
  check(
    `no unfair spot up to ${process.env.FAR} m`,
    runs.every(r => !r.over || r.fair),
  );
}

if (process.env.EVERY) {
  for (const every of [4, 8, 12, 16, 24]) {
    const jobs = [];
    for (let i = 0; i < 12; i += 2)
      jobs.push({ type: 'every', every, seeds: [seedOf(700 + i), seedOf(701 + i)] });
    const scores = (await runTrials(jobs)).flat();
    console.log(
      `     ${240 / every} decisions a second from 1300 m to 2300 m: ${scores.filter(s => s >= 2300).length} of 12 alive (${scores.join(' ')})`,
    );
  }
}

finish();
