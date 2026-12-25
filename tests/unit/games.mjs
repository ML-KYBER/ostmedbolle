import { spawnSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { replay } from '../../site/assets/js/games/sim/core.js';
import { createBot } from '../support/flugt-bot.mjs';
import { fingerprint, play } from '../support/game-bots.mjs';

const GAMES = ['fang', 'slange', 'ost', 'vende', 'brud', 'flugt'],
  RUNS = +(process.env.RUNS || 12),
  verifier = fileURLToPath(new URL('../../site/assets/js/games/sim/verify.js', import.meta.url));
let failures = 0;
const check = (ok, label) => {
  if (!ok) {
    failures++;
    console.log(`FAIL ${label}`);
  }
};
const replays = id => import(`../../site/assets/js/games/sim/${id}.js`);
const fails = (fn, label) => {
  try {
    fn();
    check(false, `${label} accepted`);
  } catch {
    check(true, label);
  }
};
const fixtures = [];

for (const id of GAMES) {
  const sim = await replays(id),
    scores = [];
  for (let run = 0; run < RUNS; run++) {
    const seed = (0x9e3779b9 * (run + 1) + id.length * 7919) >>> 0,
      played = await play(id, seed);
    if (!played.over) {
      console.log(`${id} seed ${seed}: bot still alive at the tick cap, skipped`);
      continue;
    }
    const result = replay(sim, played.head, played.chunks);
    check(result.score === played.score, `${id} ${seed} score ${result.score} vs ${played.score}`);
    check(result.end === played.end, `${id} ${seed} end`);
    check(fingerprint(result.game) === played.print, `${id} ${seed} state`);
    scores.push(played.score);
    if (run < 3)
      fixtures.push({
        id,
        head: played.head,
        chunks: played.chunks,
        score: played.score,
        print: played.print,
      });

    const withEvents = played.chunks.filter(chunk => chunk.ev.length);
    if (withEvents.length) {
      const tampered = structuredClone(played.chunks);
      const target = tampered.find(chunk => chunk.ev.length);
      target.ev[0][0] += 1;
      let changed = false;
      try {
        const forged = replay(sim, played.head, tampered);
        changed = fingerprint(forged.game) !== played.print;
      } catch {
        changed = true;
      }
      if (!changed)
        console.log(`${id} ${seed}: shifting one input by a tick changed nothing (harmless input)`);
    }
    const cut = structuredClone(played.chunks);
    cut[cut.length - 1].end -= 1;
    fails(() => replay(sim, played.head, cut), `${id} ${seed} cut short`);
    const longer = structuredClone(played.chunks);
    longer[longer.length - 1].end += 240;
    fails(() => replay(sim, played.head, longer), `${id} ${seed} run past game over`);
    const badCode = structuredClone(played.chunks);
    badCode[0].ev.unshift([0, 'z']);
    fails(() => replay(sim, played.head, badCode), `${id} ${seed} unknown input`);
    if (played.chunks[0].ev.length) {
      const fractional = structuredClone(played.chunks);
      fractional[0].ev[0].push(0.5);
      fails(() => replay(sim, played.head, fractional), `${id} ${seed} wrong arity`);
    }
    const backwards = structuredClone(played.chunks);
    backwards[0].ev.unshift([
      -1,
      Object.keys(sim.INPUTS)[0],
      ...Array(sim.INPUTS[Object.keys(sim.INPUTS)[0]]).fill(0),
    ]);
    fails(() => replay(sim, played.head, backwards), `${id} ${seed} negative tick`);
  }
  console.log(`${id}: ${scores.length} runs, scores ${scores.join(' ')}`);
}

const one = fixtures.find(f => f.id === 'brud');
const job = { game: 'brud', v: 1, head: one.head, chunks: one.chunks };
const out = spawnSync('node', [verifier], { input: JSON.stringify(job) });
const parsed = JSON.parse(out.stdout.toString());
check(parsed.ok && parsed.score === one.score, `verify.js brud ${out.stdout} ${out.stderr}`);
check(!out.stderr.length, `verify.js stderr: ${out.stderr}`);
const old = spawnSync('node', [verifier], { input: JSON.stringify({ ...job, v: 0 }) });
check(JSON.parse(old.stdout.toString()).error === 'version', 'verify.js old version');
const junk = spawnSync('node', [verifier], { input: '{"game":"../core"' });
check(JSON.parse(junk.stdout.toString()).ok === false, 'verify.js junk');
const flugt = fixtures.find(f => f.id === 'flugt');
const flown = spawnSync('node', [verifier], {
  input: JSON.stringify({ game: 'flugt', v: 1, head: flugt.head, chunks: flugt.chunks }),
});
const flownResult = JSON.parse(flown.stdout.toString());
check(
  flownResult.ok && flownResult.score === flugt.score,
  `verify.js flugt ${flown.stdout} ${flown.stderr}`,
);

if (process.env.FIXTURES) {
  const flugtSim = await replays('flugt'),
    looker = createBot(flugtSim),
    far = await play('flugt', 0x5eed, {
      head: { w: 1440, h: 900, top: 72 },
      policy: (game, recorder) => {
        if (game.score < 1700) for (const code of looker.decide(game)) recorder.queue(code);
      },
    });
  check(far.over && far.score >= 1700, `long flugt fixture reaches ${far.score} m`);
  fixtures.push({
    id: 'flugt',
    head: far.head,
    chunks: far.chunks,
    score: far.score,
    print: far.print,
  });
  writeFileSync(process.env.FIXTURES, JSON.stringify(fixtures));
}
console.log(failures ? `${failures} failures` : 'all sim checks pass');
process.exit(failures ? 1 : 0);
