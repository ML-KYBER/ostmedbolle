import { SIM_VERSION, replay } from './core.js';

const GAMES = ['fang', 'slange', 'ost', 'vende', 'brud', 'flugt'];

const parts = [];
for await (const part of process.stdin) parts.push(part);

let job;
try {
  job = JSON.parse(Buffer.concat(parts).toString('utf8')) ?? {};
} catch {
  job = {};
}
const known = GAMES.includes(job.game) && job.v === SIM_VERSION;
const sim = known && (await import(`./${job.game}.js`));

let result;
try {
  if (!known) throw new Error('version');
  const { score, end } = replay(sim, job.head, job.chunks);
  result = { ok: true, score, end };
} catch (error) {
  result = { ok: false, error: String(error && error.message) };
}
process.stdout.write(JSON.stringify(result));
