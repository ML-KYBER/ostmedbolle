import { SCORE_API } from '../core/config.js';
import { ownNames } from './name-key.js';

export const TOP_GAMES = ['fang', 'slange', 'ost', 'vende', 'brud', 'flugt'];

const cleanRows = rows =>
  rows
    .filter(row => row && typeof row.n === 'string' && Number.isFinite(row.s))
    .slice(0, 10)
    .map(row => ({ n: row.n, s: row.s }));

export async function fetchBoards(id, signal) {
  const response = await fetch(`${SCORE_API}?g=${id}`, { cache: 'no-store', signal });
  if (!response.ok) throw new Error('liste');
  const data = await response.json();
  if (!data || !Array.isArray(data.day) || !Array.isArray(data.all)) throw new Error('liste');
  return { day: cleanRows(data.day), all: cleanRows(data.all) };
}

const readRank = (name, entry) =>
  entry && Number.isInteger(entry.rank) && entry.rank > 0 ? { name, rank: entry.rank } : null;

const better = (a, b) => (!a || (b && b.rank < a.rank) ? b : a);

export function readPlace(data) {
  const place = { day: null, all: null };
  if (!data || !Array.isArray(data.plads)) return place;
  for (const own of data.plads) {
    if (!own || typeof own.n !== 'string' || own.n.length < 1 || own.n.length > 12) continue;
    place.day = better(place.day, readRank(own.n, own.day));
    place.all = better(place.all, readRank(own.n, own.all));
  }
  return place;
}

export async function fetchPlace(id, signal) {
  const names = ownNames();
  if (!names.length) return null;
  try {
    const response = await fetch(SCORE_API, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'plads', game: id, navne: names }),
      signal,
    });
    if (!response.ok) return null;
    return readPlace(await response.json());
  } catch (error) {
    return null;
  }
}
