import {
  EXAMPLES,
  addToHistory,
  createAsker,
  questionFromHash,
  questionToHash,
} from '../coming-soon/kort/js/ask-logic.js';
import { CHEESE_FAMILIES, fold } from '../coming-soon/kort/js/ask-words.js';
import { steder } from '../coming-soon/kort/steder.js';

let ok = 0,
  fail = 0;
const check = (name, condition, detail = '') => {
  if (condition) ok++;
  else {
    fail++;
    console.log(`FAIL ${name} ${detail}`);
  }
};

const asker = createAsker(steder);
const COPENHAGEN = [
  'Nørrebro',
  'Østerbro',
  'Indre by',
  'Frederiksberg',
  'Amager',
  'Vesterbro',
  'Nordvest',
];
const CENTRE = { lat: 55.676, lon: 12.568 };
const distanceTo = place => Math.hypot(place.lat - CENTRE.lat, place.lon - CENTRE.lon);
const context = {
  openState: place => (place.t ? place.t[1].length > 0 : null),
  distance: distanceTo,
  inCopenhagen: place => COPENHAGEN.includes(place.by),
  random: () => 0,
};
const withoutPosition = { ...context, distance: null };

const run = (text, ctx = context) => {
  const q = asker.parse(text);
  return { q, a: asker.answer(q, ctx), line: asker.readback(q, Boolean(ctx.distance)) };
};

const CASES = [
  [
    'billigste bolle på Nørrebro der er åben nu',
    { areas: ['Nørrebro'], openNow: true, sort: 'pris-op', limit: 1 },
    'Den billigste åbne bolle på Nørrebro',
  ],
  [
    'de 3 billigste åbne boller på Nørrebro',
    { areas: ['Nørrebro'], openNow: true, sort: 'pris-op', limit: 3 },
    'De 3 billigste åbne boller på Nørrebro',
  ],
  [
    '3 billigste boller på nørrebro',
    { areas: ['Nørrebro'], sort: 'pris-op', limit: 3 },
    'De 3 billigste boller på Nørrebro',
  ],
  [
    'billigste boller på Østerbro',
    { areas: ['Østerbro'], sort: 'pris-op', limit: 5 },
    'De 5 billigste boller på Østerbro',
  ],
  ['dyreste bolle', { sort: 'pris-ned', limit: 1 }, 'Den dyreste bolle'],
  ['de 2 dyreste', { sort: 'pris-ned', limit: 2 }, 'De 2 dyreste boller'],
  [
    'bedste boller på Vesterbro',
    { areas: ['Vesterbro'], sort: 'score', limit: 5 },
    'De 5 bedste boller på Vesterbro',
  ],
  ['top 3', { sort: 'score', limit: 3 }, 'De 3 bedste boller'],
  [
    'top 10 på amager',
    { areas: ['Amager'], sort: 'score', limit: 10 },
    'De 10 bedste boller på Amager',
  ],
  [
    '5 steder på Frederiksberg',
    { areas: ['Frederiksberg'], sort: 'score', limit: 5 },
    '5 boller på Frederiksberg, højeste score først',
  ],
  [
    'højest bedømte i indre by',
    { areas: ['Indre by'], sort: 'score', limit: 5 },
    'De 5 bedste boller i Indre by',
  ],
  [
    'bolle på nb',
    { areas: ['Nørrebro'], sort: 'score', limit: null },
    'Boller på Nørrebro, højeste score først',
  ],
  ['nv', { areas: ['Nordvest'] }, 'Boller i Nordvest, højeste score først'],
  [
    'frb og city',
    { areas: ['Frederiksberg', 'Indre by'] },
    'Boller på Frederiksberg og i Indre by, højeste score først',
  ],
  [
    'nørrebro og østerbro',
    { areas: ['Nørrebro', 'Østerbro'] },
    'Boller på Nørrebro og Østerbro, højeste score først',
  ],
  ['i aarhus', { areas: ['Aarhus'] }, 'Boller i Aarhus, højeste score først'],
  ['kbh', { copenhagen: true }, 'Boller i København, højeste score først'],
  [
    'under 40 kr',
    { where: [{ field: 'pris', op: '<', value: 40 }] },
    'Boller under 40 kr., højeste score først',
  ],
  [
    'bolle under 30 kroner på vesterbro',
    { areas: ['Vesterbro'], where: [{ field: 'pris', op: '<', value: 30 }] },
    'Boller på Vesterbro under 30 kr., højeste score først',
  ],
  [
    'over 50 kr',
    { where: [{ field: 'pris', op: '>', value: 50 }] },
    'Boller over 50 kr., højeste score først',
  ],
  [
    'højst 35',
    { where: [{ field: 'pris', op: '<=', value: 35 }] },
    'Boller højst 35 kr., højeste score først',
  ],
  [
    'mellem 30 og 40 kr',
    {
      where: [
        { field: 'pris', op: '>=', value: 30 },
        { field: 'pris', op: '<=', value: 40 },
      ],
    },
    'Boller mellem 30 og 40 kr., højeste score først',
  ],
  [
    'mellem 40 og 20 kr',
    {
      where: [
        { field: 'pris', op: '>=', value: 20 },
        { field: 'pris', op: '<=', value: 40 },
      ],
    },
    'Boller mellem 20 og 40 kr., højeste score først',
  ],
  [
    'score over 5',
    { where: [{ field: 'bmo', op: '>', value: 5 }] },
    'Boller med score over 5, højeste score først',
  ],
  [
    'mindst 4,5 point',
    { where: [{ field: 'bmo', op: '>=', value: 4.5 }] },
    'Boller med score mindst 4,5, højeste score først',
  ],
  [
    '40 kr',
    { where: [{ field: 'pris', op: '<=', value: 40 }] },
    'Boller højst 40 kr., højeste score først',
  ],
  ['åben nu', { openNow: true }, 'Åbne boller, højeste score først'],
  [
    'åbent nu på østerbro',
    { openNow: true, areas: ['Østerbro'] },
    'Åbne boller på Østerbro, højeste score først',
  ],
  ['hvad åbner', { openNow: true }, 'Åbne boller, højeste score først'],
  ['bolle med comté', { cheeses: ['Comté'] }, 'Boller med Comté, højeste score først'],
  [
    'gammel knas og danbo',
    { cheeses: ['Gammel knas', 'Danbo'] },
    'Boller med Gammel knas eller Danbo, højeste score først',
  ],
  [
    'vesterhavsost under 40 kr',
    { cheeses: ['Vesterhavsost'], where: [{ field: 'pris', op: '<', value: 40 }] },
    'Boller med Vesterhavsost under 40 kr., højeste score først',
  ],
  ['nyeste besøg', { sort: 'nyeste', limit: 5 }, 'De 5 senest besøgte boller'],
  ['seneste bolle', { sort: 'nyeste', limit: 1 }, 'Den senest besøgte bolle'],
  [
    '2 nyeste på nørrebro',
    { sort: 'nyeste', limit: 2, areas: ['Nørrebro'] },
    'De 2 senest besøgte boller på Nørrebro',
  ],
  ['to besøg', { minVisits: 2 }, 'Genbesøgte boller, højeste score først'],
  ['genbesøgt', { minVisits: 2 }, 'Genbesøgte boller, højeste score først'],
  ['besøgt to gange', { minVisits: 2 }, 'Genbesøgte boller, højeste score først'],
  ['bedste kaffe', { sort: 'kaffe', limit: 5 }, 'De 5 steder med bedst kaffe'],
  [
    'bedste kaffe på vesterbro',
    { sort: 'kaffe', areas: ['Vesterbro'], limit: 5 },
    'De 5 steder med bedst kaffe på Vesterbro',
  ],
  ['kaffe', { sort: 'kaffe', limit: null }, 'Alle boller, bedste kaffe først'],
  ['mest sødt', { sort: 'sodt' }, 'Alle boller, bedste sødt først'],
  [
    'sødt på nørrebro',
    { sort: 'sodt', areas: ['Nørrebro'] },
    'Boller på Nørrebro, bedste sødt først',
  ],
  ['overrask mig', { random: true, limit: 1 }, 'En tilfældig bolle'],
  [
    'overrask mig på østerbro',
    { random: true, areas: ['Østerbro'], limit: 1 },
    'En tilfældig bolle på Østerbro',
  ],
  ['tæt på mig', { near: true, sort: 'naer', limit: 10 }, '10 boller tæt på dig, nærmeste først'],
  [
    'billigste i nærheden',
    { near: true, sort: 'pris-op', limit: 5 },
    'De 5 billigste boller tæt på dig',
  ],
  [
    'nærmeste åbne bolle',
    { near: true, openNow: true, sort: 'naer', limit: 1 },
    'Den nærmeste åbne bolle tæt på dig',
  ],
  [
    'billig og åben nu',
    { sort: 'pris-op', openNow: true, limit: null },
    'Åbne boller, billigste først',
  ],
  ['ikke dyr', { sort: 'pris-op' }, 'Alle boller, billigste først'],
  ['NØRREBRO!!!', { areas: ['Nørrebro'] }, 'Boller på Nørrebro, højeste score først'],
  ['noerrebro', { areas: ['Nørrebro'] }, 'Boller på Nørrebro, højeste score først'],
  ['oesterbro', { areas: ['Østerbro'] }, 'Boller på Østerbro, højeste score først'],
  ['nørebro', { areas: ['Nørrebro'] }, 'Boller på Nørrebro, højeste score først'],
  [
    'billgste bolle på norrebroo',
    { areas: ['Nørrebro'], sort: 'pris-op', limit: 1 },
    'Den billigste bolle på Nørrebro',
  ],
  [
    'bedst bolle på vesterbo',
    { areas: ['Vesterbro'], sort: 'score', limit: 1 },
    'Den bedste bolle på Vesterbro',
  ],
  [
    'vesterhavsost på amager',
    { areas: ['Amager'], cheeses: ['Vesterhavsost'] },
    'Boller på Amager med Vesterhavsost, højeste score først',
  ],
  [
    'hvad er den billigste bolle med gammel knas der er åben nu på nørrebro',
    { areas: ['Nørrebro'], cheeses: ['Gammel knas'], openNow: true, sort: 'pris-op', limit: 1 },
    'Den billigste åbne bolle på Nørrebro med Gammel knas',
  ],
];

for (const [text, expected, line] of CASES) {
  const { q, line: got } = run(text);
  for (const [key, value] of Object.entries(expected))
    check(
      `${text}: ${key}`,
      JSON.stringify(q[key]) === JSON.stringify(value),
      JSON.stringify(q[key]),
    );
  check(`${text}: no unknown`, q.unknown.length === 0, JSON.stringify(q.unknown));
  check(`${text}: readback`, got === line, `\n   got      ${got}\n   expected ${line}`);
}
check('case count', CASES.length >= 30, String(CASES.length));

{
  const { q } = run('');
  check('empty: flagged', q.empty && !q.nonsense && q.unknown.length === 0);
  check('whitespace and punctuation: empty', run('  ?!  ').q.empty);
}
{
  const { q, a } = run('blablabla xyzzy');
  check('nonsense: flagged', q.nonsense === true);
  check(
    'nonsense: both words reported',
    q.unknown.join(',') === 'blablabla,xyzzy',
    q.unknown.join(','),
  );
  void a;
}
{
  const { q, a } = run('billigste bolle på Nørrebro snavs');
  check('mixed: ignored words reported', q.unknown.join(',') === 'snavs');
  check('mixed: still answered', a.indices.length === 1 && !q.nonsense);
}
check('prototype words are plain words', run('constructor toString __proto__').q.nonsense === true);
check('negation is reported, not guessed', run('ikke åben').q.unknown.includes('ikke'));
check('numbers alone become a limit', run('7').q.limit === 7);
check(
  'huge numbers are not a limit',
  run('9999').q.limit === null && run('9999').q.unknown.length === 1,
);
check(
  'stop words only gives everything',
  run('find en bolle').a.total === steder.filter(p => !p.lukket).length,
);

const placesOf = answer => answer.indices.map(i => steder[i]);
const priceOf = place => place.besog[0].pris;
{
  const { a } = run('billigste boller på nørrebro');
  const prices = placesOf(a).map(priceOf);
  check('cheapest: at most 5', a.indices.length === 5);
  check(
    'cheapest: all Nørrebro',
    placesOf(a).every(p => p.by === 'Nørrebro'),
  );
  check(
    'cheapest: ascending',
    prices.every((p, i) => i === 0 || prices[i - 1] <= p),
    prices.join(),
  );
  const all = steder
    .filter(p => p.by === 'Nørrebro' && !p.lukket && priceOf(p) != null)
    .map(priceOf)
    .sort((x, y) => x - y);
  check(
    'cheapest: really the cheapest',
    prices.join() === all.slice(0, 5).join(),
    `${prices} vs ${all.slice(0, 5)}`,
  );
}
{
  const { a, q } = run('åben nu på østerbro');
  check(
    'open: only known open',
    placesOf(a).every(p => p.t && p.t[1].length > 0),
  );
  const unknown = steder.filter(p => p.by === 'Østerbro' && !p.lukket && !p.t).length;
  check(
    'open: unknown hours counted',
    a.unknownHours === unknown && unknown > 0,
    `${a.unknownHours} vs ${unknown}`,
  );
  check('open: parsed', q.openNow);
}
{
  const { a } = run('under 30 kr');
  check(
    'price: strictly under',
    placesOf(a).every(p => priceOf(p) != null && priceOf(p) < 30) && a.indices.length > 0,
  );
  const { a: between } = run('mellem 30 og 40 kr');
  check(
    'price: between inclusive',
    placesOf(between).every(p => priceOf(p) >= 30 && priceOf(p) <= 40) &&
      between.indices.length > 0,
  );
}
{
  const { a } = run('bolle med comté');
  check(
    'cheese: every hit has it',
    placesOf(a).every(p => p.besog.some(v => fold(v.ostetype ?? '').includes('comte'))) &&
      a.indices.length > 0,
  );
  const expected = steder.filter(
    p => !p.lukket && p.besog.some(v => fold(v.ostetype ?? '').includes('comte')),
  ).length;
  check('cheese: none missed', a.indices.length === expected, `${a.indices.length} vs ${expected}`);
}
{
  const { a } = run('nyeste besøg');
  const dates = placesOf(a).map(p => p.besog[0].dato);
  check(
    'newest: descending',
    dates.every((d, i) => i === 0 || dates[i - 1] >= d),
    dates.join(),
  );
  const top = steder
    .filter(p => !p.lukket)
    .map(p => p.besog[0].dato)
    .sort()
    .reverse()[0];
  check('newest: first is newest', dates[0] === top);
}
{
  const { a } = run('bedste kaffe');
  const coffee = placesOf(a).map(p => p.besog[0].kaffe);
  check(
    'coffee: descending',
    coffee.every((c, i) => i === 0 || coffee[i - 1] >= c),
    coffee.join(),
  );
}
{
  const { a, q } = run('to besøg');
  check(
    'revisited: all have two',
    placesOf(a).every(p => p.besog.length >= 2) && a.indices.length > 0 && q.minVisits === 2,
  );
}
{
  const { a } = run('tæt på mig');
  const distances = placesOf(a).map(distanceTo);
  check(
    'near: ascending by distance',
    distances.every((d, i) => i === 0 || distances[i - 1] <= d),
  );
  const { a: lost, line } = run('tæt på mig', withoutPosition);
  check(
    'near without position: asks for it',
    lost.needsLocation === true && lost.indices.length > 0,
  );
  check(
    'near without position: readback stays honest',
    line === '10 boller tæt på dig, højeste score først',
    line,
  );
  check('near with position: no ask', a.needsLocation === false);
}
{
  const { a, q } = run('overrask mig på nørrebro');
  check('random: one place', a.indices.length === 1 && q.random);
  check('random: respects filter', steder[a.indices[0]].by === 'Nørrebro');
  const high = { ...context, random: () => 0.999 };
  const { a: other } = run('overrask mig på nørrebro', high);
  check('random: the dice decide', other.indices[0] !== a.indices[0]);
}
{
  const { a } = run('bolle på nørrebro');
  check(
    'closed places never listed',
    placesOf(a).every(p => !p.lukket),
  );
  const all = run('alle').a;
  check(
    'everything excludes closed',
    all.indices.every(i => !steder[i].lukket),
  );
  const { a: none } = run('under 5 kr på nørrebro');
  check('empty result is an empty list', none.indices.length === 0 && none.total === 0);
  const sorted = run('højeste').a;
  check('no limit: default order is score then name', placesOf(sorted).length > 0);
}
{
  const first = run('bolle').a.indices.map(i => steder[i].besog[0].bmo ?? -1);
  check(
    'default order: score descending',
    first.every((s, i) => i === 0 || first[i - 1] >= s),
  );
}

const covered = new Set();
for (const place of steder)
  for (const visit of place.besog) {
    if (!visit.ostetype) continue;
    const hit = CHEESE_FAMILIES.some(f => fold(visit.ostetype).includes(f.match));
    check(`cheese family covers "${visit.ostetype}"`, hit);
    covered.add(visit.ostetype);
  }
check('cheese families seen', covered.size > 10);

{
  let history = addToHistory([], 'Nørrebro');
  history = addToHistory(history, 'åben nu');
  history = addToHistory(history, 'nørrebro');
  check(
    'history: newest first, no duplicates',
    history.join('|') === 'nørrebro|åben nu',
    history.join('|'),
  );
  let long = [];
  for (let i = 0; i < 9; i++) long = addToHistory(long, `spørgsmål ${i}`);
  check('history: five at most', long.length === 5 && long[0] === 'spørgsmål 8');
  check('history: blank ignored', addToHistory(['a'], '   ').join() === 'a');
}
{
  const hash = questionToHash('billigste bolle på Nørrebro & åben?');
  check('hash: encoded', hash.startsWith('#spoerg=') && !/[ åø&?]/.test(hash.slice(1)), hash);
  check('hash: round trip', questionFromHash(hash) === 'billigste bolle på Nørrebro & åben?');
  check('hash: bare', questionFromHash('#spoerg') === '');
  check(
    'hash: other hashes ignored',
    questionFromHash('#rute') === null && questionFromHash('') === null,
  );
  check('hash: broken escape does not throw', questionFromHash('#spoerg=%E0%A4%A') === '');
  check('hash: long input cut', questionFromHash(`#spoerg=${'a'.repeat(500)}`).length === 200);
}
{
  check('examples: six', EXAMPLES.length === 6);
  for (const example of EXAMPLES) {
    const { q, a } = run(example);
    check(
      `example understood: ${example}`,
      !q.nonsense && q.unknown.length === 0 && a.indices.length > 0,
      JSON.stringify(q.unknown),
    );
  }
}

console.log(`spoerg_logic: ok ${ok}, fail ${fail}`);
process.exit(fail ? 1 : 0);
