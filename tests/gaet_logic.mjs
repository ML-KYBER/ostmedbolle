import {
  ARROWS,
  CLUE_KEYS,
  SHARE_URL,
  activeStreak,
  answerFor,
  bearingIndex,
  candidatesOf,
  compareGuess,
  dayNumber,
  finishGame,
  formatCountdown,
  restoreGame,
  secondsToMidnight,
  shareText,
  statsLine,
} from '../coming-soon/kort/js/guess-logic.js';
import { steder } from '../coming-soon/kort/steder.js';

let ok = 0,
  fail = 0;
const check = (name, condition) => {
  if (condition) ok++;
  else {
    fail++;
    console.log(`FAIL ${name}`);
  }
};

const make = (slug, lat, lon, visit) => ({
  slug,
  navn: slug,
  lat,
  lon,
  besog: [{ dato: '2024-05-01', bmo: 4, pris: 30, ostetype: 'Havarti', ...visit }],
});

const pool = candidatesOf([...steder]);
check(
  'candidates have price and score',
  pool.every(p => p.besog[0].bmo != null && p.besog[0].pris != null),
);
check(
  'candidates sorted by slug',
  pool.every((p, i) => !i || pool[i - 1].slug < p.slug),
);
check('some candidates', pool.length > 50);

const DISTRICTS = [
  'Nørrebro',
  'Østerbro',
  'Indre by',
  'Frederiksberg',
  'Amager',
  'Vesterbro',
  'Nordvest',
];
const metersFromCentre = place => {
  const radians = Math.PI / 180,
    a =
      Math.sin(((place.lat - 55.676) * radians) / 2) ** 2 +
      Math.cos(55.676 * radians) *
        Math.cos(place.lat * radians) *
        Math.sin(((place.lon - 12.568) * radians) / 2) ** 2;
  return 12742000 * Math.asin(Math.sqrt(a));
};
check(
  'candidates all in the Copenhagen area',
  pool.every(p => DISTRICTS.includes(p.by) || metersFromCentre(p) < 15000),
);
check(
  'no candidate in Aarhus',
  pool.every(p => p.by !== 'Aarhus'),
);
check(
  'places far away are left out',
  steder.some(p => metersFromCentre(p) > 50000 && !pool.includes(p)),
);
check(
  'far place is no candidate',
  !candidatesOf([make('far', 19.5, -96.9), make('near', 55.68, 12.57)]).some(p => p.slug === 'far'),
);
check(
  'near place is a candidate',
  candidatesOf([make('far', 19.5, -96.9), make('near', 55.68, 12.57)]).length === 1,
);

const first = answerFor(1, [...steder]),
  again = answerFor(1, [...steder].reverse());
check('pick deterministic', first.slug === again.slug);
check('day 1 and day 2 differ', answerFor(1, steder).slug !== answerFor(2, steder).slug);
check(
  'answers are candidates',
  [1, 2, 3, 50, 400].every(day => pool.includes(answerFor(day, steder))),
);
const seen = new Set();
for (let day = 1; day <= 400; day++) seen.add(answerFor(day, steder).slug);
check('answers spread over the candidates', seen.size > pool.length * 0.6, seen.size);

const extra = make('aaa-extra', 55.68, 12.57);
const days = Array.from({ length: 400 }, (_, i) => i + 1);
const withExtra = days.map(day => answerFor(day, [...steder, extra]).slug);
const without = days.map(day => answerFor(day, steder).slug);
check(
  'adding a place changes only the days it wins',
  days.every((_, i) => withExtra[i] === without[i] || withExtra[i] === 'aaa-extra'),
);
check(
  'the extra place wins some days but few',
  withExtra.filter(s => s === 'aaa-extra').length < 20,
);
const dropped = answerFor(30, steder).slug;
const withoutOne = days.map(
  day =>
    answerFor(
      day,
      steder.filter(p => p.slug !== dropped),
    ).slug,
);
check(
  'removing a place changes only the days it won',
  days.every((_, i) => withoutOne[i] === without[i] || without[i] === dropped),
);
check(
  'today stays put when an unrelated place is added',
  answerFor(11, steder).slug === answerFor(11, [...steder, make('zzz-new', 55.7, 12.55)]).slug ||
    answerFor(11, [...steder, make('zzz-new', 55.7, 12.55)]).slug === 'zzz-new',
);

check('1 Dec 2026 is day 1', dayNumber(new Date('2026-12-01T10:00:00+01:00')) === 1);
check('2 Dec 2026 is day 2', dayNumber(new Date('2026-12-02T00:30:00+01:00')) === 2);
check(
  'late evening UTC is next day in Copenhagen',
  dayNumber(new Date('2026-12-01T23:30:00Z')) === 2,
);
check('summer time day', dayNumber(new Date('2027-07-01T12:00:00+02:00')) === 213);

const centre = { lat: 55.68, lon: 12.57 };
const offsets = [
  [1, 0],
  [1, 1],
  [0, 1],
  [-1, 1],
  [-1, 0],
  [-1, -1],
  [0, -1],
  [1, -1],
];
offsets.forEach(([north, east], i) => {
  const to = { lat: centre.lat + north * 0.01, lon: centre.lon + east * 0.0178 };
  check(`bearing ${i}`, bearingIndex(centre, to) === i);
  const result = compareGuess({ ...make('a', centre.lat, centre.lon) }, make('b', to.lat, to.lon));
  check(`arrow ${i}`, result.distance.arrow === ARROWS[i]);
});
check('eight different arrows', new Set(ARROWS).size === 8);

const here = make('a', 55.68, 12.57),
  near = make('b', 55.685, 12.57),
  far = make('c', 55.75, 12.57);
check('same place is right', compareGuess(here, here).distance.state === 'ret');
check('same place shows here', compareGuess(here, here).distance.word === 'her');
check('under 1 km is close', compareGuess(here, near).distance.state === 'taet');
check('over 1 km is wrong', compareGuess(here, far).distance.state === 'forkert');
check('distance text in km', /^7,\d km$/.test(compareGuess(here, far).distance.value));
check('distance text in m', compareGuess(here, near).distance.value === '560 m');

const price = (guess, answer) =>
  compareGuess(make('a', 55, 12, { pris: guess }), make('b', 55.1, 12.1, { pris: answer })).price;
check('price dearer', price(20, 40).word === 'dyrere' && price(20, 40).state === 'forkert');
check('price cheaper', price(40, 20).word === 'billigere');
check('price same', price(30, 30).word === 'samme' && price(30, 30).state === 'ret');
check('price close', price(30, 33).state === 'taet' && price(30, 33).word === 'dyrere');
check('price shows guess price', price(28, 40).value === '28 kr.');

const score = (guess, answer) =>
  compareGuess(make('a', 55, 12, { bmo: guess }), make('b', 55.1, 12.1, { bmo: answer })).score;
check('score higher', score(3, 5).word === 'højere' && score(3, 5).state === 'forkert');
check('score lower', score(5, 3).word === 'lavere');
check('score same', score(4.1, 4.1).word === 'samme' && score(4.1, 4.1).state === 'ret');
check('score close', score(4, 4.4).state === 'taet');
check('score shows comma', score(4.1, 3).value === '4,1');

const cheese = (guess, answer) =>
  compareGuess(make('a', 55, 12, { ostetype: guess }), make('b', 55.1, 12.1, { ostetype: answer }))
    .cheese;
check('cheese matches', cheese('Havarti', 'Havarti').state === 'ret');
check('cheese matches ignoring case', cheese('havarti', 'Havarti').state === 'ret');
check('cheese differs', cheese('Havarti', 'Gouda').state === 'forkert');
check(
  'unknown cheese is its own kind',
  cheese(null, null).state === 'ret' && cheese(null, null).value === 'ukendt',
);
check('unknown differs from known', cheese(null, 'Gouda').state === 'forkert');

const year = (guess, answer) =>
  compareGuess(
    make('a', 55, 12, { dato: `${guess}-03-01` }),
    make('b', 55.1, 12.1, { dato: `${answer}-03-01` }),
  ).year;
check('year earlier', year(2022, 2024).word === 'senere' && year(2022, 2024).state === 'forkert');
check('year later', year(2025, 2023).word === 'tidligere');
check('year same', year(2023, 2023).word === 'samme år' && year(2023, 2023).state === 'ret');
check('year close', year(2023, 2024).state === 'taet');
check('year shows guess year', year(2022, 2024).value === '2022');

const comparisons = [compareGuess(here, far), compareGuess(here, near), compareGuess(near, near)];
const text = shareText(7, comparisons, true);
const lines = text.split('\n');
check('share header', lines[0] === 'Gæt bollen #7 3/6');
check('share has one row per guess', lines.slice(1, -1).length === comparisons.length);
check(
  'rows have five squares',
  lines.slice(1, -1).every(line => [...line].length === 5),
);
check(
  'rows use the three colours',
  lines
    .slice(1, -1)
    .join('')
    .match(/[🟧🟨⬜]/gu).length === 15,
);
check('all right row is orange', lines[3] === '🟧🟧🟧🟧🟧');
check(
  'share ends with link',
  lines.at(-1) === SHARE_URL && SHARE_URL === 'https://ostmedbolle.dk/kort/#gaet-bollen',
);
check('lost share says X', shareText(7, comparisons, false).startsWith('Gæt bollen #7 X/6'));
check('five clue keys', CLUE_KEYS.length === 5);

check(
  'countdown hours and minutes',
  formatCountdown(5 * 3600 + 12 * 60) === 'Næste bolle om 5 t 12 min',
);
check('countdown minutes only', formatCountdown(12 * 60) === 'Næste bolle om 12 min');
check('countdown whole hours', formatCountdown(3 * 3600) === 'Næste bolle om 3 t');
check('countdown never zero', formatCountdown(5) === 'Næste bolle om 1 min');
check('seconds to midnight', secondsToMidnight(new Date('2026-12-11T22:00:00Z')) === 3600);
check('short day in spring', secondsToMidnight(new Date('2027-03-28T00:30:00Z')) === 77400);
check('long day in autumn', secondsToMidnight(new Date('2026-10-24T22:30:00Z')) === 88200);
check('just before midnight', secondsToMidnight(new Date('2026-12-11T22:59:30Z')) === 30);

const slugs = new Set(['x', 'y', 'z']);
let game = restoreGame(null, 5, slugs);
check('fresh game', game.day === 5 && game.guesses.length === 0 && !game.done && game.played === 0);
game.guesses = ['x', 'y'];
finishGame(game, true);
check('win counted', game.played === 1 && game.wins === 1 && game.streak === 1 && game.best === 1);
check(
  'same day restored',
  restoreGame(JSON.parse(JSON.stringify(game)), 5, slugs).guesses.length === 2,
);
check('same day keeps done', restoreGame(game, 5, slugs).done === true);
let next = restoreGame(game, 6, slugs);
check('new day resets board', next.guesses.length === 0 && !next.done && next.day === 6);
check('new day keeps stats', next.played === 1 && next.wins === 1 && next.streak === 1);
next.guesses = ['z'];
finishGame(next, true);
check('streak continues', next.streak === 2 && next.best === 2);
check('stats line', statsLine(next, 6) === 'Spillet 2, vundet 2, stime 2');
let skipped = restoreGame(next, 9, slugs);
check('streak lapses after a skipped day', activeStreak(skipped, 9) === 0);
finishGame(skipped, true);
check('streak restarts after a gap', skipped.streak === 1 && skipped.best === 2);
let lost = restoreGame(skipped, 10, slugs);
finishGame(lost, false);
check('loss resets streak', lost.streak === 0 && lost.played === 4 && lost.wins === 3);
check(
  'unknown saved slugs dropped',
  restoreGame({ day: 5, guesses: ['x', 'q', 'x'] }, 5, slugs).guesses.join() === 'x',
);
check('garbage storage is fine', restoreGame('nonsense', 5, slugs).played === 0);

console.log(`ok ${ok}, fail ${fail}`);
process.exit(fail ? 1 : 0);
