import { bmoScore, kitScore } from './score-rule.js';

export const GRADE_LABELS = [
  ['bolle', 'Bollen'],
  ['ost', 'Osten'],
  ['smor', 'Smørret'],
  ['kaffe', 'Kaffen'],
  ['sodt', 'Det søde'],
];

function graded(grades, keys) {
  return keys.every(key => typeof grades[key] === 'number');
}

export function scoresOf(grades) {
  const base = graded(grades, ['bolle', 'smor', 'ost']);
  const all = base && graded(grades, ['kaffe', 'sodt']);
  return { bmo: base ? bmoScore(grades) : null, kit: all ? kitScore(grades) : null };
}
