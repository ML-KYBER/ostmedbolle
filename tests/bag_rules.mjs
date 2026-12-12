import { DEFAULTS } from '../coming-soon/bag/bake-options.js';
import {
  browning,
  browningBand,
  normalize,
  round1,
  score,
  verdict,
} from '../coming-soon/bag/bake-rules.js';
import { decodeSeed, encodeSeed, hasSeed } from '../coming-soon/bag/bake-seed.js';
import { closestPlaces, shareText } from '../coming-soon/bag/bake-compare.js';
import { steder } from '../coming-soon/kort/steder.js';

const DASH = new RegExp(String.fromCharCode(8212));
let ok = 0;
let fail = 0;
const check = (name, passed, info = '') => {
  if (passed) ok++;
  else {
    fail++;
    console.log('FAIL', name, info);
  }
};
const base = { ...DEFAULTS };
const make = patch => ({ ...base, ...patch });

const golden = make({ dough: 0, proof: 3, temp: 200, minutes: 15 });
check('default bun browns to gylden', browningBand(browning(golden)).id === 'gylden');
check(
  'browning rises with time',
  browning(make({ minutes: 25 })) > browning(make({ minutes: 10 })),
);
check('browning rises with heat', browning(make({ temp: 240 })) > browning(make({ temp: 180 })));
check(
  'brioche browns faster than wheat',
  browning(make({ dough: 3 })) > browning(make({ dough: 0 })),
);
check('pale bun band', browningBand(browning(make({ temp: 150, minutes: 10 }))).id === 'raa');
check('burnt band', browningBand(browning(make({ temp: 260, minutes: 40 }))).id === 'braendt');

const sour = make({ dough: 2, proof: 7, temp: 215, minutes: 14 });
const wheat = make({ dough: 0, proof: 7, temp: 215, minutes: 14 });
check('surdej lifts bolle over hvede at the same hævning', score(sour).bolle > score(wheat).bolle);
check('right browning lifts bolle', score(golden).bolle > score(make({ minutes: 6 })).bolle);
check(
  'burnt is a penalty on bolle',
  score(make({ temp: 260, minutes: 40 })).bolle < score(golden).bolle,
);
check(
  'burnt is a penalty on smør and ost',
  score(make({ temp: 260, minutes: 40, butter: 2 })).smor < score(make({ butter: 2 })).smor &&
    score(make({ temp: 260, minutes: 40 })).ost < score(make({})).ost,
);
check(
  'hævning in the dough window beats far outside',
  score(make({ dough: 2, proof: 7 })).bolle > score(make({ dough: 2, proof: 0 })).bolle,
);

const toast = make({ cut: 2 });
check(
  'melted butter on ristet lifts smør',
  score({ ...toast, butter: 3 }).smor > score({ ...toast, butter: 2 }).smor,
);
check(
  'melted butter on cold bun is worse than thick',
  score(make({ cut: 1, butter: 3 })).smor < score(make({ cut: 1, butter: 2 })).smor,
);
check(
  'no butter scores lowest smør',
  score(make({ butter: 0 })).smor < score(make({ butter: 1 })).smor,
);
check(
  'butter on a whole bun is penalised',
  score(make({ cut: 0, butter: 2 })).smor < score(make({ cut: 1, butter: 2 })).smor,
);

const aged = make({ cheese: 1 });
check(
  'lagret with a thick slice beats lagret thin',
  score({ ...aged, thickness: 6 }).ost > score({ ...aged, thickness: 1 }).ost,
);
check(
  'lagret beats mild at the right thickness',
  score({ ...aged, thickness: 6 }).ost > score(make({ cheese: 0, thickness: 4 })).ost,
);
check(
  'vegansk is lowest at its best',
  score(make({ cheese: 4, thickness: 4 })).ost < score(make({ cheese: 1, thickness: 6 })).ost,
);
const old = make({ cheese: 3, thickness: 3 });
check(
  'honning with gammel ost is a bonus',
  score({ ...old, topping: 3 }).ost > score({ ...old, topping: 0 }).ost,
);
check(
  'honning bonus is bigger on gammel than on mild',
  score({ ...old, topping: 3 }).ost - score({ ...old, topping: 0 }).ost >
    score(make({ cheese: 0, topping: 3 })).ost - score(make({ cheese: 0, topping: 0 })).ost,
);

let inRange = true;
let oneDecimal = true;
for (let i = 0; i < 4000; i++) {
  const r = n => Math.floor(Math.random() * n);
  const s = score({
    dough: r(4),
    proof: r(11),
    temp: 150 + 5 * r(23),
    minutes: 5 + r(36),
    cut: r(3),
    butter: r(4),
    cheese: r(5),
    thickness: 1 + r(8),
    topping: r(5),
  });
  for (const key of ['bolle', 'smor', 'ost', 'total']) {
    if (s[key] < 1 || s[key] > 6) inRange = false;
    if (round1(s[key]) !== s[key]) oneDecimal = false;
  }
}
check('every score stays 1 to 6', inRange);
check('every score has one decimal', oneDecimal);

const fixture = score(
  make({ dough: 2, proof: 7, temp: 215, minutes: 14, cut: 2, butter: 3, cheese: 1, thickness: 6 }),
);
const total = round1(
  (fixture.ost * 2 + fixture.bolle * 3 + fixture.smor) / 6 -
    (Math.max(fixture.bolle, fixture.smor, fixture.ost) -
      Math.min(fixture.bolle, fixture.smor, fixture.ost)) /
      12,
);
check(
  'total follows the BMO formula',
  fixture.total === Math.min(6, Math.max(1, total)),
  `${fixture.total} ${total}`,
);
check('a great bun scores above 5', fixture.total > 5);
check('an unbaked bun is below 3', score(make({ temp: 150, minutes: 5 })).total < 3);

check('verdict for burnt', verdict(make({ temp: 260, minutes: 40 })).includes('brændt'));
check(
  'verdict for honning on gammel',
  verdict(make({ cheese: 3, topping: 3, thickness: 3 })).includes('Honning'),
);
check('verdict has no em dash', !DASH.test(verdict(base)));
check('verdict for whole bun', verdict(make({ cut: 0 })).includes('Skær'));

check(
  'normalize clamps wild input',
  normalize({
    dough: 99,
    proof: -4,
    temp: 999,
    minutes: 0,
    cut: 9,
    butter: -1,
    cheese: 12,
    thickness: 40,
    topping: 8,
  }).temp === 260,
);
check('normalize fills missing', normalize({}).minutes === DEFAULTS.minutes);

for (const choices of [
  base,
  sour,
  make({
    dough: 3,
    proof: 10,
    temp: 260,
    minutes: 40,
    cut: 2,
    butter: 3,
    cheese: 4,
    thickness: 8,
    topping: 4,
  }),
  make({
    dough: 1,
    proof: 0,
    temp: 150,
    minutes: 5,
    cut: 0,
    butter: 1,
    cheese: 2,
    thickness: 1,
    topping: 2,
  }),
]) {
  const seed = encodeSeed(choices);
  check(
    'seed round trip ' + seed,
    JSON.stringify(decodeSeed('#' + seed)) === JSON.stringify(normalize(choices)),
  );
  check('seed is recognised ' + seed, hasSeed('#' + seed));
}
check('seed has the oven pair', encodeSeed(sour).includes('o=215-14'));
check('seed starts with d', encodeSeed(sour).startsWith('d=2&h=7&o=215-14'));
check(
  'bad seed falls back to defaults',
  JSON.stringify(decodeSeed('#d=x&h=&o=abc')) === JSON.stringify(normalize(DEFAULTS)),
);
check(
  'out of range seed is clamped',
  decodeSeed('#d=9&h=99&o=999-99&s=9&b=9&c=9&m=99&t=9').temp === 260,
);
check('empty hash is no seed', !hasSeed('') && !hasSeed('#kort'));

const places = closestPlaces({ bolle: 5, smor: 5, ost: 5 }, steder);
check('three closest places', places.length === 3);
check(
  'closest places are ordered',
  places[0].distance <= places[1].distance && places[1].distance <= places[2].distance,
);
check('closest places are distinct', new Set(places.map(p => p.slug)).size === 3);
check(
  'closest places carry slugs',
  places.every(p => /^[a-z0-9-]+$/.test(p.slug)),
);
const all = steder
  .filter(p => !p.lukket)
  .map(p => p.besog.find(v => [v.bolle, v.smor, v.ost].every(x => typeof x === 'number')))
  .filter(Boolean);
check(
  'the closest place is truly the closest',
  all.every(v => Math.hypot(v.bolle - 5, v.smor - 5, v.ost - 5) >= places[0].distance - 1e-9),
);
const fakes = [
  { navn: 'A', slug: 'a', by: 'X', besog: [{ bolle: 5, smor: 5, ost: 5, bmo: 5 }] },
  { navn: 'B', slug: 'b', by: 'X', besog: [{ bolle: 1, smor: 1, ost: 1, bmo: 1 }] },
  { navn: 'C', slug: 'c', by: 'X', lukket: true, besog: [{ bolle: 5, smor: 5, ost: 5, bmo: 5 }] },
  {
    navn: 'D',
    slug: 'd',
    by: 'X',
    besog: [
      { bolle: null, smor: 5, ost: 5, bmo: 5 },
      { bolle: 4, smor: 4, ost: 4, bmo: 4 },
    ],
  },
];
const fromFakes = closestPlaces({ bolle: 5, smor: 5, ost: 5 }, fakes);
check('closed places are skipped', !fromFakes.some(p => p.slug === 'c'));
check(
  'a visit with a missing score falls back to an older one',
  fromFakes.find(p => p.slug === 'd')?.bolle === 4,
);
check('exact match comes first', fromFakes[0].slug === 'a');
check(
  'share text has scores and link',
  shareText({ bolle: 4.5, smor: 3, ost: 5.2, total: 4.4 }, 'https://x/bag/#d=1').includes(
    'bolle 4,5, smør 3,0, ost 5,2',
  ),
);
check(
  'share text has no em dash',
  !DASH.test(shareText({ bolle: 4.5, smor: 3, ost: 5.2, total: 4.4 }, 'u')),
);

console.log(`ok ${ok}, fail ${fail}`);
process.exit(fail ? 1 : 0);
