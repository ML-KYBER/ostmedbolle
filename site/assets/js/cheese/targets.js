import { storage } from '../core/utils.js';

export const BET_GAMES = ['fang', 'slange', 'ost', 'vende', 'brud'];

export const FLOORS = {
  fang: [35, 70, 105],
  slange: [8, 16, 24],
  ost: [15, 30, 45],
  vende: [40, 80, 120],
  brud: [200, 400, 600],
};

export const TIERS = [
  { id: 'godt', name: 'Godt', factor: 2, share: 0.5 },
  { id: 'staerkt', name: 'Stærkt', factor: 5, share: 0.8 },
  { id: 'vildt', name: 'Vildt', factor: 10, share: 0.9 },
];

export const HISTORY_SIZE = 20;
export const MIN_HISTORY = 5;
export const MAX_STAKE = 20;
export const START_STAKE = 5;

const key = id => `bmo-${id}-seneste`;

export function recentScores(id) {
  try {
    const list = JSON.parse(storage.get(key(id)));
    if (!Array.isArray(list)) return [];
    return list.filter(score => Number.isInteger(score) && score >= 0).slice(-HISTORY_SIZE);
  } catch (error) {
    return [];
  }
}

export function rememberScore(id, score) {
  if (!Number.isInteger(score) || score < 0) return;
  storage.set(key(id), JSON.stringify([...recentScores(id), score].slice(-HISTORY_SIZE)));
}

export function targetsFor(id, scores = recentScores(id)) {
  const floors = FLOORS[id];
  const sorted = [...scores].sort((a, b) => a - b);
  const targets = [];
  TIERS.forEach((tier, index) => {
    const pick =
      sorted.length < MIN_HISTORY ? 0 : sorted[Math.ceil(sorted.length * tier.share) - 1];
    const lowest = index ? targets[index - 1] + 1 : 0;
    targets.push(Math.max(pick, floors[index], lowest));
  });
  return targets;
}

export const stakeLimit = bank => Math.max(0, Math.min(MAX_STAKE, bank));
