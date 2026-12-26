import { createRandom, createRecorder } from '../../../site/assets/js/games/sim/core.js';
import * as flugtSim from '../../../site/assets/js/games/sim/flugt.js';
import { DIRECTIONS } from '../../../site/assets/js/games/sim/slange.js';
import { createCasualBot } from '../flugt/bot.mjs';

const flugtBots = new WeakMap();

const HEADERS = [
  { w: 390, h: 844, top: 64 },
  { w: 1440, h: 900, top: 72 },
  { w: 820, h: 1180, top: 70 },
];

const policies = {
  fang(game, recorder, random) {
    if (recorder.tick % 6) return;
    const target = game.buns
      .filter(bun => bun.st === 0 && bun.kind !== 1)
      .sort((a, b) => b.y - a.y)[0];
    if (target && random() < 0.93)
      recorder.queue('x', Math.round(target.x + random.between(-20, 20)));
    const burnt = game.buns.find(bun => bun.st === 0 && bun.kind === 1 && bun.y > 100);
    if (burnt && random() < 0.08)
      recorder.queue('s', Math.round(burnt.x), Math.round(burnt.y), 115);
    if (random() < 0.01) recorder.queue('k', (random() * 4) | 0, random() < 0.5 ? 1 : 0);
    if (random() < 0.004) recorder.queue('u');
    if (random() < 0.002) recorder.queue('d', Math.round(random.between(-40, 40)));
    if (random() < 0.001)
      recorder.queue('r', 600 + ((random() * 600) | 0), 700 + ((random() * 300) | 0));
  },
  slange(game, recorder, random) {
    if (recorder.tick % 8) return;
    const head = game.body[0];
    const target = game.gold || game.food;
    const blocked = (x, y) =>
      x < 0 ||
      y < 0 ||
      x >= game.cols ||
      y >= game.rows ||
      game.body.some(part => part.x === x && part.y === y) ||
      game.rocks.some(part => part.x === x && part.y === y);
    const options = DIRECTIONS.map((dir, i) => ({ i, x: head.x + dir[0], y: head.y + dir[1] }))
      .filter(option => !blocked(option.x, option.y))
      .map(option => ({
        ...option,
        d: target ? Math.abs(option.x - target.x) + Math.abs(option.y - target.y) : 0,
      }))
      .sort((a, b) => a.d - b.d);
    if (!options.length) return;
    const choice = random() < 0.9 ? options[0] : options[(random() * options.length) | 0];
    recorder.queue('t', choice.i);
  },
  ost(game, recorder, random) {
    if (!game.act || game.lock > 0) return;
    const top = game.layers[game.layers.length - 1];
    if (Math.abs(game.act.x - top.x) < 4 && random() < 0.5) recorder.queue('d');
    else if (random() < 0.003) recorder.queue('d');
  },
  vende(game, recorder, random) {
    if (recorder.tick % 50 === 0) recorder.queue('f', (random() * game.cards.length) | 0);
  },
  brud(game, recorder, random) {
    if (game.balls.some(ball => ball.stuck) && random() < 0.01) recorder.queue('l');
    if (recorder.tick % 4) return;
    const ball = game.balls.filter(ball => !ball.stuck).sort((a, b) => b.y - a.y)[0];
    if (ball && random() < 0.6)
      recorder.queue('x', Math.round((ball.x + random.between(-55, 55)) * 100));
    if (random() < 0.01) recorder.queue('k', (random() * 4) | 0, random() < 0.5 ? 1 : 0);
    if (random() < 0.003) recorder.queue('d', Math.round(random.between(-3000, 3000)));
  },
  flugt(game, recorder, random) {
    if (!flugtBots.has(game))
      flugtBots.set(game, createCasualBot(flugtSim, (random() * 4294967296) >>> 0));
    for (const code of flugtBots.get(game).decide(game)) recorder.queue(code);
    if (game.dive && game.grounded) recorder.queue('t');
    else if (!game.grounded && game.vy < 0 && random() < 0.004) recorder.queue('s');
    else if (random() < 0.001) recorder.queue('u');
  },
};

export function fingerprint(game) {
  return JSON.stringify(game, (key, value) => (typeof value === 'function' ? undefined : value));
}

export async function play(id, seed, { maxTicks = 240 * 900, head: fixed, policy } = {}) {
  const sim = await import(`../../../site/assets/js/games/sim/${id}.js`);
  const random = createRandom(seed ^ 0x5bd1e995);
  const head = { seed, ...(fixed || HEADERS[seed % HEADERS.length]) };
  const recorder = createRecorder(sim, head);
  const game = recorder.game;
  const chunks = [];
  while (!game.over && recorder.tick < maxTicks) {
    (policy || policies[id])(game, recorder, random);
    recorder.step();
    if (recorder.due() || game.over) chunks.push(recorder.take());
  }
  return {
    head,
    chunks,
    over: game.over,
    score: game.score,
    end: recorder.tick,
    print: fingerprint(game),
  };
}
