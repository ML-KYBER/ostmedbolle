import { replay } from '../../../site/assets/js/games/sim/core.js';
import { play } from './bots.mjs';

const [id, seed, policyName = 'bot'] = process.argv.slice(2);
const head = { w: 390, h: 844, top: 64 };
if (policyName === 'replay') {
  const parts = [];
  for await (const part of process.stdin) parts.push(part);
  let result;
  try {
    const sim = await import(`../../../site/assets/js/games/sim/${id}.js`);
    result = {
      score: replay(sim, { seed: Number(seed) >>> 0, ...head }, JSON.parse(Buffer.concat(parts)))
        .score,
    };
  } catch (error) {
    result = { error: error.message };
  }
  process.stdout.write(JSON.stringify(result));
  process.exit(0);
}
const policies = {
  bot: undefined,
  quick: (game, recorder) => {
    if (id === 'ost' && recorder.tick % 40 === 20) recorder.queue('d');
  },
  idle: () => {},
  straight: (game, recorder) => {
    if (recorder.tick === 1) recorder.queue('t', Number(seed) % 4);
  },
};
const played = await play(id, Number(seed) >>> 0, { head, policy: policies[policyName] });
process.stdout.write(
  JSON.stringify({
    head,
    chunks: played.chunks,
    score: played.score,
    end: played.end,
    over: played.over,
  }),
);
