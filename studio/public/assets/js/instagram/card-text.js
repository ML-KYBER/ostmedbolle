import { number, price } from '../core/format.js';

const SCORES = [
  ['bolle', 'Bolle'],
  ['ost', 'Ost'],
  ['smor', 'Smør'],
  ['kaffe', 'Kaffe'],
  ['sodt', 'Sødt'],
];

export function cardFacts(place, visit) {
  return {
    name: place.navn,
    town: place.by,
    bmo: visit.bmo,
    price: visit.pris,
    scores: SCORES.filter(([key]) => Number.isFinite(visit[key])).map(([key, label]) => ({
      label,
      value: visit[key],
    })),
  };
}

export function captionText(facts) {
  const lines = [
    `${facts.name}, ${facts.town}`,
    facts.scores.map(score => `${score.label} ${number(score.value)}.`).join(' '),
    `BMO-score: ${number(facts.bmo, 1)} ud af 6.`,
  ];
  if (Number.isFinite(facts.price))
    lines.push(`En bolle med ost koster ${price(facts.price).replace(/\u00a0/g, ' ')}`);
  return lines.join('\n');
}
