import { Buffer } from 'node:buffer';
import process from 'node:process';
import { SIM_VERSION, replay } from './core.js';

const GAMES = ['fang', 'slange', 'ost', 'vende', 'brud', 'flugt'];

const readJob = async () => {
  const parts = [];
  for await (const part of process.stdin) parts.push(part);
  try {
    return JSON.parse(Buffer.concat(parts).toString('utf8')) ?? {};
  } catch {
    return {};
  }
};

const play = async ({ game, v, head, chunks }) => {
  if (!GAMES.includes(game) || v !== SIM_VERSION) return { ok: false, error: 'version' };
  const sim = await import(`./${game}.js`);
  try {
    const { score, end } = replay(sim, head, chunks);
    return { ok: true, score, end };
  } catch (error) {
    return { ok: false, error: String(error && error.message) };
  }
};

process.stdout.write(JSON.stringify(await play(await readJob())));
