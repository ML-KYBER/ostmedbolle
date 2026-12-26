export const GRADE_LABELS = [
  ['bolle', 'Bollen'],
  ['ost', 'Osten'],
  ['smor', 'Smørret'],
  ['kaffe', 'Kaffen'],
  ['sodt', 'Det søde'],
];

function round1(value) {
  return Math.floor(value * 10 + 0.5) / 10;
}

function spread(values) {
  return Math.max(...values) - Math.min(...values);
}

export function bmoScore(visit) {
  const { bolle, smor, ost } = visit;
  return round1((ost * 2 + bolle * 3 + smor) / 6 - spread([ost, bolle, smor]) / 12);
}

export function kitScore(visit) {
  const { bolle, smor, ost, kaffe, sodt } = visit;
  return round1(
    (sodt * 2 + kaffe + ost * 2 + bolle * 3 + smor) / 9 -
      spread([bolle, smor, ost, kaffe, sodt]) / 18,
  );
}

function graded(grades, keys) {
  return keys.every(key => typeof grades[key] === 'number');
}

export function scoresOf(grades) {
  const base = graded(grades, ['bolle', 'smor', 'ost']);
  const all = base && graded(grades, ['kaffe', 'sodt']);
  return { bmo: base ? bmoScore(grades) : null, kit: all ? kitScore(grades) : null };
}
