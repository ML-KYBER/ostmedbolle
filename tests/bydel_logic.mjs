import {
  awardMedals,
  leaderText,
  pickVerdicts,
  rankedPlaces,
  sortRows,
  summarise,
} from '../coming-soon/bydel/standings.js';
import { collectDistricts, labelOf, slugOf } from '../coming-soon/bydel/districts.js';
import { designKey, flagDesign } from '../coming-soon/bydel/flag-design.js';
import { steder } from '../coming-soon/kort/steder.js';

let ok = 0,
  fail = 0;
const check = (name, passed, info = '') => {
  if (passed) ok++;
  else {
    fail++;
    console.log('FAIL', name, info);
  }
};
const same = (name, actual, expected) =>
  check(name, JSON.stringify(actual) === JSON.stringify(expected), JSON.stringify(actual));

const place = (navn, score, pris, dato = '2024-01-10', first = dato, visits = 1) => ({
  slug: navn.toLowerCase(),
  navn,
  score,
  pris,
  dato,
  first,
  visits,
});
const group = (name, places) => ({ name, label: name, places });

const fixture = [
  group('A', [place('a1', 5, 30), place('a2', 4.2, 28), place('a3', 3, 50), place('a4', 4.8, 40)]),
  group('B', [place('b1', 4, 30), place('b2', 4.6, 30), place('b3', 4.6, 32)]),
  group('C', [place('c1', 3.1, 20), place('c2', 3.1, 20), place('c3', 3.1, 20)]),
  group('D', [
    place('d1', 5, 10, '2025-06-01', '2025-06-01'),
    place('d2', 4.4, 60, '2025-06-01', '2025-06-01'),
  ]),
  group('E', [place('e1', 4.6, 45, '2022-02-02')]),
  group('F', [place('f1', 3.9, 36), place('f2', 3.9, 36), place('f3', 3.9, 36)]),
];

const summaries = fixture.map(summarise);
const byName = Object.fromEntries(summaries.map(row => [row.name, row]));
same('mean score of A', byName.A.score, 4.3);
same('median price of A (even count)', byName.A.price, 35);
same('median price of B (odd count)', byName.B.price, 30);
same('best place of A', byName.A.best.navn, 'a1');
same(
  'best place tie goes to the more recent visit',
  rankedPlaces([place('x', 4, 30, '2023-01-01'), place('y', 4, 30, '2024-01-01')])[0].navn,
  'y',
);
same('cheapest good place of A', byName.A.cheapestGood.navn, 'a2');
same('cheapest good place ignores scores under 4', byName.C.cheapestGood, null);
same('cheapest good tie goes to the higher score', byName.B.cheapestGood.navn, 'b2');
check('D has two places and is not eligible', !byName.D.eligible);
check('A is eligible', byName.A.eligible);
same('first date of D', byName.D.first, '2025-06-01');
same('visits are summed', byName.A.visits, 4);

const medalled = awardMedals(summaries);
const medals = Object.fromEntries(medalled.map(row => [row.name, row]));
same('score gold is the highest average among eligible', medals.B.medals.score, 'guld');
same('score silver', medals.A.medals.score, 'sølv');
same('score bronze', medals.F.medals.score, 'bronze');
same('score fourth place gets nothing', medals.C.medals.score, null);
same('price gold is the lowest median', medals.C.medals.price, 'guld');
same('price silver', medals.B.medals.price, 'sølv');
same('price bronze', medals.A.medals.price, 'bronze');
same('count gold goes to the most places', medals.A.medals.count, 'guld');
same(
  'count medals reach small districts too',
  [medals.D.medals.count, medals.E.medals.count],
  ['bronze', null],
);
same('ineligible district gets no score medal', medals.D.medals.score, null);
same('tally of A', medals.A.tally, { guld: 1, sølv: 1, bronze: 1 });
same('total of A', medals.A.total, 3);

const tied = awardMedals(
  [
    group('P', [place('p1', 4, 30), place('p2', 4, 30), place('p3', 4, 30)]),
    group('Q', [place('q1', 4, 30), place('q2', 4, 30), place('q3', 4, 30)]),
    group('R', [place('r1', 3, 30), place('r2', 3, 30), place('r3', 3, 30)]),
  ].map(summarise),
);
same('a tie shares gold', [tied[0].medals.score, tied[1].medals.score], ['guld', 'guld']);
same('after a shared gold the next value gets silver', tied[2].medals.score, 'sølv');
same(
  'all three tie on price',
  tied.map(row => row.medals.price),
  ['guld', 'guld', 'guld'],
);

const total = sortRows(medalled, 'total').map(row => row.name);
same('default sort is the medal table, gold first', total.slice(0, 3), ['B', 'A', 'C']);
same(
  'reversing the total reverses the order',
  sortRows(medalled, 'total', 1).map(row => row.name),
  [...total].reverse(),
);
const priceOrder = sortRows(medalled, 'price').map(row => row.price);
check(
  'price sorts ascending by default',
  priceOrder.every((v, i) => i === 0 || priceOrder[i - 1] <= v),
  priceOrder.join(),
);
const scoreOrder = sortRows(medalled, 'score').map(row => row.score);
check(
  'score order is descending',
  scoreOrder.every((value, i) => i === 0 || scoreOrder[i - 1] >= value),
  scoreOrder.join(),
);
const withMissing = sortRows(
  [...medalled, { ...medals.A, name: 'Z', label: 'Z', price: null }],
  'price',
);
same(
  'a missing price sorts last in both directions',
  [
    withMissing.at(-1).name,
    sortRows([...medalled, { ...medals.A, name: 'Z', label: 'Z', price: null }], 'price', -1).at(-1)
      .name,
  ],
  ['Z', 'Z'],
);
same(
  'name sorts in Danish order',
  sortRows(medalled, 'name').map(row => row.label),
  ['A', 'B', 'C', 'D', 'E', 'F'],
);

const verdicts = pickVerdicts(medalled);
same('highest score verdict', verdicts.get('B').id, 'highest');
same('most visited verdict', verdicts.get('A').id, 'mostVisited');
same('cheapest verdict', verdicts.get('C').id, 'cheapest');
same('dearest verdict', verdicts.get('F').id, 'dearest');
same('newcomer verdict goes to the newest first visit', verdicts.get('D').id, 'newcomer');
same('small district gets the too few verdict', verdicts.get('E').id, 'tooFew');
check('verdicts hold their numbers', /4,4/.test(verdicts.get('B').text), verdicts.get('B').text);
check(
  'no verdict has a dash or an upper case run',
  [...verdicts.values()].every(v => !/—|[A-ZÆØÅ]{3}/.test(v.text)),
);
check('every district has exactly one verdict', verdicts.size === fixture.length);

check(
  'leader text names the leader and a medal',
  /^B fører bydelskampen lige nu: guld for .*\.$/.test(leaderText(medalled)),
  leaderText(medalled),
);

same('label of the abroad sector', labelOf('Udlandet'), 'Verden');
same('slug of Resten af Danmark', slugOf('Resten af Danmark'), 'resten-af-danmark');
same('slug of Østerbro', slugOf('Østerbro'), 'oesterbro');

const real = collectDistricts(steder);
const placeTotal = real.reduce((sum, row) => sum + row.places.length, 0);
check(
  'every place with a visit is in a district',
  placeTotal === steder.filter(p => p.besog.length).length,
  placeTotal,
);
check(
  'Nørrebro, Østerbro, Indre by, Amager, Vesterbro, Nordvest and Frederiksberg are there',
  [
    'Nørrebro',
    'Østerbro',
    'Indre by',
    'Amager',
    'Vesterbro',
    'Nordvest',
    'Frederiksberg',
    'Resten af Danmark',
    'Udlandet',
  ].every(name => real.some(row => row.name === name)),
);
check(
  'no place is in two districts',
  new Set(real.flatMap(row => row.places.map(p => p.slug))).size === placeTotal,
);
const realRows = awardMedals(real.map(summarise));
check(
  'gold medals exist in every discipline',
  ['score', 'price', 'count'].every(key => realRows.some(row => row.medals[key] === 'guld')),
);
check(
  'real numbers are finite',
  realRows.every(row => row.count > 0 && (row.score == null || Number.isFinite(row.score))),
);
const keys = realRows.map(row => designKey(flagDesign(row.name)));
check('every real district has its own flag', new Set(keys).size === keys.length, keys.join(' | '));
same(
  'flag design is deterministic',
  designKey(flagDesign('Nørrebro')),
  designKey(flagDesign('Nørrebro')),
);
check(
  'flags use only the brand colours',
  realRows.every(row =>
    flagDesign(row.name).colours.every(c => ['orange', 'cream', 'cheese'].includes(c)),
  ),
);
check('flag initial is the first letter', flagDesign('Østerbro').initial === 'Ø');

console.log(`bydel_logic: ok ${ok}, fail ${fail}`);
process.exit(fail ? 1 : 0);
