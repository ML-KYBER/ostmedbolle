import { spawnSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as brud from '../../site/assets/js/games/sim/brud.js';
import { replay } from '../../site/assets/js/games/sim/core.js';
import * as fang from '../../site/assets/js/games/sim/fang.js';
import * as flugt from '../../site/assets/js/games/sim/flugt.js';
import * as ost from '../../site/assets/js/games/sim/ost.js';
import * as slange from '../../site/assets/js/games/sim/slange.js';
import * as vende from '../../site/assets/js/games/sim/vende.js';
import { createBot } from '../support/flugt/bot.mjs';
import { fingerprint, play } from '../support/games/bots.mjs';
import { createSuite } from '../support/suite.mjs';

const GAMES = { fang, slange, ost, vende, brud, flugt };
const RUNS = Number(process.env.RUNS || 12);
const verifier = fileURLToPath(
  new URL('../../site/assets/js/games/sim/verify.js', import.meta.url),
);

const { check, finish } = createSuite();

const throws = work => {
  try {
    work();
    return false;
  } catch {
    return true;
  }
};

const fixtures = [];

/** Every way of changing a recorded game that the replay has to refuse. */
const refusesTampering = (sim, played, label) => {
  const [input, values] = Object.entries(sim.INPUTS)[0];
  const changes = [
    ['cut short', chunks => (chunks.at(-1).end -= 1)],
    ['run past game over', chunks => (chunks.at(-1).end += 240)],
    ['unknown input', chunks => chunks[0].ev.unshift([0, 'z'])],
    ...(played.chunks[0].ev.length ? [['wrong arity', chunks => chunks[0].ev[0].push(0.5)]] : []),
    ['negative tick', chunks => chunks[0].ev.unshift([-1, input, ...Array(values).fill(0)])],
  ];
  for (const [what, change] of changes) {
    const chunks = structuredClone(played.chunks);
    change(chunks);
    check(
      `${label} ${what}`,
      throws(() => replay(sim, played.head, chunks)),
    );
  }
};

for (const [id, sim] of Object.entries(GAMES)) {
  let ended = 0;
  for (let turn = 0; ended < RUNS && turn < 2 * RUNS; turn++) {
    const seed = (0x9e3779b9 * (turn + 1) + id.length * 7919) >>> 0;
    const played = await play(id, seed);
    // Now and then the player is too good to lose. Then the next seed is played instead.
    if (!played.over) continue;
    ended++;
    const result = replay(sim, played.head, played.chunks);
    check(`${id} ${seed} score ${result.score} vs ${played.score}`, result.score === played.score);
    check(`${id} ${seed} end`, result.end === played.end);
    check(`${id} ${seed} state`, fingerprint(result.game) === played.print);
    if (ended <= 3)
      fixtures.push({
        id,
        head: played.head,
        chunks: played.chunks,
        score: played.score,
        print: played.print,
      });

    refusesTampering(sim, played, `${id} ${seed}`);
  }
  check(`${id}: ${RUNS} games were played to the end`, ended === RUNS, ended);
}

/** An hour of cheese without a mistake: ten seconds of work while every layer was touched each step. */
const stacksForAnHour = async () => {
  const drop = (game, recorder) => {
    const top = game.layers.at(-1);
    if (game.act && game.lock <= 0 && Math.abs(game.act.x - top.x) < 4) recorder.queue('d');
  };
  const tower = await play('ost', 7, { maxTicks: 3600 * 240, policy: drop });
  const started = performance.now();
  check(
    'a replay that stops halfway is refused',
    throws(() => replay(ost, tower.head, tower.chunks)),
  );
  const took = performance.now() - started;
  check(`the replay of ${tower.score} points is quick`, tower.score > 20000 && took < 2000, took);
};
await stacksForAnHour();

const one = fixtures.find(f => f.id === 'brud');
const job = { game: 'brud', v: 1, head: one.head, chunks: one.chunks };
const out = spawnSync('node', [verifier], { input: JSON.stringify(job) });
const parsed = JSON.parse(out.stdout.toString());
check(`verify.js brud ${out.stdout} ${out.stderr}`, parsed.ok && parsed.score === one.score);
check(`verify.js stderr: ${out.stderr}`, !out.stderr.length);
const old = spawnSync('node', [verifier], { input: JSON.stringify({ ...job, v: 0 }) });
check('verify.js old version', JSON.parse(old.stdout.toString()).error === 'version');
const junk = spawnSync('node', [verifier], { input: '{"game":"../core"' });
check('verify.js junk', JSON.parse(junk.stdout.toString()).ok === false);
const recorded = fixtures.find(f => f.id === 'flugt');
const flown = spawnSync('node', [verifier], {
  input: JSON.stringify({ game: 'flugt', v: 1, head: recorded.head, chunks: recorded.chunks }),
});
const flownResult = JSON.parse(flown.stdout.toString());
check(
  `verify.js flugt ${flown.stdout} ${flown.stderr}`,
  flownResult.ok && flownResult.score === recorded.score,
);

if (process.env.FIXTURES) {
  const looker = createBot(GAMES.flugt);
  const far = await play('flugt', 0x5eed, {
    head: { w: 1440, h: 900, top: 72 },
    policy: (game, recorder) => {
      if (game.score < 1700) for (const code of looker.decide(game)) recorder.queue(code);
    },
  });
  check(`long flugt fixture reaches ${far.score} m`, far.over && far.score >= 1700);
  fixtures.push({
    id: 'flugt',
    head: far.head,
    chunks: far.chunks,
    score: far.score,
    print: far.print,
  });
  writeFileSync(process.env.FIXTURES, JSON.stringify(fixtures));
}
finish();
