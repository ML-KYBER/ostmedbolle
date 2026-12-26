// A measurement more than a test: bots play Bolleflugten many times, and the numbers must lie in
// the ranges that make the game fair. Bounds are in the check names and beside the constants.
import { PIECE_LIST } from '../../site/assets/js/games/sim/flugt-pieces.js';
import { speedAt } from '../../site/assets/js/games/sim/flugt-world.js';
import * as sim from '../../site/assets/js/games/sim/flugt.js';
import { createCasualBot } from '../support/flugt-bot.mjs';
import { runTrials, seedOf, survivable } from '../support/flugt-trials.mjs';
import { createSuite } from '../support/suite.mjs';

const { check, begin, finish } = createSuite();

const SEEDS_PER_PIECE = 20;
const CAREFUL = { runs: 50, goal: 1500, mustReach: 45 };
const CASUAL = { runs: 200, metres: [150, 350], slices: [8, 25] };
// The speeds at which each of the four zones begins and ends.
const ZONE_SPEEDS = [
  [7, speedAt(400)],
  [speedAt(400), speedAt(900)],
  [speedAt(900), 14],
  [14, 14],
];

const median = list => [...list].sort((a, b) => a - b)[list.length >> 1];
const note = text => console.log(`     ${text}`);
const between = (value, [low, high]) => value >= low && value <= high;
const times = (count, build) => Array.from({ length: count }, (_, i) => build(i));

// Before its findings count, the search for unfair spots is tried on one it must find.
const judged = trap => {
  const game = sim.create({ seed: seedOf(77) });
  const bot = createCasualBot(sim, 5, { scatter: 0.2, slip: 0.3 });
  const snapshots = [];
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

const theSearch = () => {
  begin('the search for unfair spots');
  const [, mistake] = judged(false);
  const [cause, trap] = judged(true);
  check('the unfair-spot search calls a casual mistake survivable', mistake);
  check('the unfair-spot search calls a pit three jumps long unfair', cause === 'pit' && !trap);
};

/** Every obstacle piece alone, at the lowest and highest speed it can appear at. */
const pieceJobs = () => {
  const jobs = [];
  for (const piece of PIECE_LIST)
    for (let zone = piece.zone; zone < 4; zone++)
      for (const speed of new Set(ZONE_SPEEDS[zone])) {
        const done = jobs.some(job => job.name === piece.name && job.speed === speed);
        if (piece.kind !== 'run' || !done)
          jobs.push({ type: 'piece', name: piece.name, zone, speed, seeds: SEEDS_PER_PIECE });
      }
  return jobs;
};

const thePieces = async () => {
  begin('pieces');
  const jobs = pieceJobs();
  const failed = (await runTrials(jobs)).filter(result => result.fails.length);
  for (const { name, zone, speed, fails } of failed)
    note(
      `${name} zone ${zone} speed ${speed.toFixed(2)}: ${fails.length} fails ${JSON.stringify(fails.slice(0, 3))}`,
    );
  check(
    `every piece at the low and high speed of its zones, ${SEEDS_PER_PIECE} seeds each (${jobs.length} cases, ${PIECE_LIST.length} pieces)`,
    !failed.length,
  );
};

const checkCourse = runs => {
  const free = Math.min(...runs.map(run => run.free));
  const lakes = runs.map(run => run.firstLake);
  const empty = Math.min(...runs.map(run => run.firstThing));
  check(
    `nothing in the way for ${free.toFixed(2)} s at least after each lake landing`,
    free >= 1.5,
  );
  check(
    `first lake from ${Math.min(...lakes)} to ${Math.max(...lakes)} m`,
    Math.min(...lakes) >= 140 && Math.max(...lakes) <= 200,
  );
  check(`the first ${empty.toFixed(2)} s are empty`, empty >= 2);
};

const checkDeaths = runs => {
  const deaths = runs.filter(run => run.over);
  for (const run of deaths)
    note(`seed ${run.seed}: ${run.score} m, ${run.cause} at x ${run.at}, survivable ${run.fair}`);
  check(
    'every death was survivable with other presses',
    deaths.every(run => run.fair),
  );
};

const aCarefulPlayer = async () => {
  begin('a careful player');
  const { runs: count, goal, mustReach } = CAREFUL;
  const jobs = times(count / 2, i => ({
    type: 'run',
    seeds: [seedOf(2 * i), seedOf(2 * i + 1)],
    goal,
  }));
  const runs = (await runTrials(jobs)).flat();
  const reached = runs.filter(run => run.score >= goal);
  checkDeaths(runs);
  check(
    `lookahead bot reaches ${goal} m in ${reached.length} of ${count} seeds`,
    reached.length >= mustReach,
  );
  const rates = runs.map(run => (run.slices * 100) / run.score);
  note(
    `slices per 100 m: min ${Math.min(...rates).toFixed(1)}, median ${median(rates).toFixed(1)}, max ${Math.max(...rates).toFixed(1)}`,
  );
  check('slices 6 to 9 per 100 m for the lookahead bot', between(median(rates), [6, 9]));
  const onTheMetre = run =>
    run.zones.length === 3 &&
    run.zones.every(([zone, metres], i) => zone === i + 1 && metres === sim.ZONES[i + 1]);
  check('a zone event at each border, on the metre', reached.every(onTheMetre));
  check(
    'near misses are noticed',
    runs.some(run => run.near > 0),
  );
  checkCourse(runs);
};

const aCasualPlayer = async () => {
  begin('a casual player');
  const jobs = times(CASUAL.runs / 10, i => ({
    type: 'casual',
    seeds: times(10, k => seedOf(1000 + 10 * i + k)),
  }));
  const runs = (await runTrials(jobs)).flat();
  const metres = median(runs.map(run => run.score));
  const slices = median(runs.map(run => run.slices));
  note(`casual bot over ${CASUAL.runs} seeds: median ${metres} m, ${slices} slices`);
  check(
    'casual median in 150 to 350 m and 8 to 25 slices',
    between(metres, CASUAL.metres) && between(slices, CASUAL.slices),
  );
};

// FAR=3000 looks for unfair spots further out than the ordinary run goes.
const farOut = async goal => {
  const jobs = times(12, i => ({
    type: 'run',
    seeds: [seedOf(900 + 2 * i), seedOf(901 + 2 * i)],
    goal,
  }));
  const runs = (await runTrials(jobs)).flat();
  for (const run of runs) {
    const crash = run.over ? `, ${run.cause} at x ${run.at}, survivable ${run.fair}` : '';
    note(`seed ${run.seed}: ${run.score} m${crash}`);
  }
  check(
    `no unfair spot up to ${goal} m`,
    runs.every(run => !run.over || run.fair),
  );
};

// EVERY=1 prints how much a player loses by deciding less often. It checks nothing.
const reactionTimes = async () => {
  for (const every of [4, 8, 12, 16, 24]) {
    const jobs = times(6, i => ({
      type: 'every',
      every,
      seeds: [seedOf(700 + 2 * i), seedOf(701 + 2 * i)],
    }));
    const scores = (await runTrials(jobs)).flat();
    const alive = scores.filter(score => score >= 2300).length;
    note(
      `${240 / every} decisions a second from 1300 m to 2300 m: ${alive} of 12 alive (${scores.join(' ')})`,
    );
  }
};

theSearch();
await thePieces();
await aCarefulPlayer();
await aCasualPlayer();
if (process.env.FAR) await farOut(+process.env.FAR);
if (process.env.EVERY) await reactionTimes();
finish();
