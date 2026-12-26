import { createRandom, createRecorder, replay } from '../../site/assets/js/games/sim/core.js';
import * as sim from '../../site/assets/js/games/sim/flugt.js';
import { createBot, createCasualBot } from '../support/flugt/bot.mjs';
import { drive, seedOf } from '../support/flugt/trials.mjs';
import { createSuite } from '../support/suite.mjs';

const { check, begin, finish } = createSuite();

function flight(speed, hold) {
  const game = sim.create({ seed: 1 });
  game.tick = Math.round(((speed - 7) / 7) * 28800);
  game.gen.at = 1e9;
  game.input('d');
  let top = 0;
  let ticks = 0;
  do {
    if (ticks === hold) game.input('e');
    game.step();
    ticks++;
    top = Math.max(top, game.y);
  } while (!game.grounded && ticks < 1000);
  return { apex: top };
}

{
  begin('physics');
  for (const speed of [7, 10.5, 14]) {
    const tap = flight(speed, 14).apex;
    const held = flight(speed, 400).apex;
    check(`a tap clears 0.9 to 1.4 at speed ${speed}`, tap >= 0.9 && tap <= 1.4, tap);
    check(`a full hold clears 2.4 to 2.8 at speed ${speed}`, held >= 2.4 && held <= 2.8, held);
  }
  const game = sim.create({ seed: 3 });
  game.gen.at = 1e9;
  game.lakes.push({ x0: 1, x1: 400 });
  let peak = 0;
  while (game.mode === 'run') game.step();
  while (game.vy > 0) game.step();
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
  check(
    'one puff rises about 1.2',
    Math.abs(puffSpeed + sim.FLY.gravity / 240 - sim.FLY.puff) < 1e-9 &&
      peak - from > 1 &&
      peak - from < 1.4,
  );
}

{
  begin('replay');
  const play = (seed, head, inputs) => {
    const recorder = createRecorder(sim, { seed, ...head });
    const random = createRandom(seed ^ 77);
    const chunks = [];
    while (!recorder.game.over && recorder.tick < 240 * 600) {
      if (inputs && random() < 0.02) recorder.queue(['d', 'e', 's', 't', 'u'][(random() * 5) | 0]);
      recorder.step();
      if (recorder.due() || recorder.game.over) chunks.push(recorder.take());
    }
    return { recorder, chunks, print: JSON.stringify(recorder.game) };
  };
  const a = play(11, { w: 390, h: 844, top: 64 }, true);
  const b = play(11, { w: 2560, h: 1440, top: 0 }, true);
  check('same seed and inputs with other w and h: equal field by field', a.print === b.print);
  check('same seed and inputs twice: same final state', play(11, {}, true).print === a.print);
  const again = replay(sim, { seed: 11, w: 390, h: 844, top: 64 }, a.chunks);
  check(
    `replay gives score ${again.score} and end tick ${again.end} as play`,
    again.score === a.recorder.game.score && again.end === a.recorder.tick,
  );
  check('replay gives the full final state', JSON.stringify(again.game) === a.print);
  const idle = sim.create({ seed: 5 });
  while (!idle.over) idle.step();
  const first = idle.items.filter(i => i.k !== 'slice').sort((p, q) => p.x - q.x)[0];
  check(
    `no input ends at the first obstacle (${idle.score} m, ${idle.crash.cause})`,
    idle.crash.cause === 'rock' && Math.abs(first.x - idle.x) < 1,
  );
  const base = sim.create({ seed: 21 });
  const bot = createBot(sim);
  drive(base, bot, g => g.score > 300);
  const twin = sim.fork(base);
  for (let i = 0; i < 1000; i++) {
    base.step();
    twin.step();
  }
  check('fork gives the same future 1000 ticks on', JSON.stringify(base) === JSON.stringify(twin));
  const recorder = createRecorder(sim, { seed: 31 });
  const looker = createBot(sim);
  const chunks = [];
  while (!recorder.game.over) {
    if (recorder.game.score < 2500)
      for (const code of looker.decide(recorder.game)) recorder.queue(code);
    recorder.step();
    if (recorder.due() || recorder.game.over) chunks.push(recorder.take());
  }
  const started = performance.now();
  const long = replay(sim, { seed: 31 }, chunks);
  const rate = long.end / ((performance.now() - started) / 1000);
  check('a long game replays at over 200,000 ticks a second', rate > 200000, Math.round(rate));
  check(
    'a long bot run replays to the same state',
    JSON.stringify(long.game) === JSON.stringify(recorder.game) &&
      long.score === recorder.game.score,
  );
}

{
  begin('near misses');
  let near = 0;
  for (let n = 0; n < 40 && !near; n++) {
    const game = sim.create({ seed: seedOf(500 + n) }, name => {
      if (name === 'near') near++;
    });
    drive(game, createCasualBot(sim, n), g => g.tick > 240 * 300);
  }
  check(`a near miss is noticed (${near})`, near > 0);
}

finish();
