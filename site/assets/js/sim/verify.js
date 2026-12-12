import { SIM_VERSION, replay } from './core.js';

const GAMES = ['fang', 'slange', 'ost', 'vende', 'brud'];

const parts = [];
for await (const part of process.stdin) parts.push(part);

let result;
try {
  const job = JSON.parse(Buffer.concat(parts).toString('utf8'));
  if (!GAMES.includes(job.game) || job.v !== SIM_VERSION) throw new Error('version');
  const sim = await import(`./${job.game}.js`);
  const { score, end } = replay(sim, job.head, job.chunks);
  result = { ok: true, score, end };
} catch (error) {
  result = { ok: false, error: String(error && error.message) };
}
process.stdout.write(JSON.stringify(result));
