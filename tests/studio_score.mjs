import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const rule = await import(
  pathToFileURL(path.join(root, 'studio', 'public', 'assets', 'js', 'score-rule.js')).href
);
const { steder } = await import(
  pathToFileURL(path.join(root, 'coming-soon', 'kort', 'steder.js')).href
);

let ok = 0;
let fail = 0;

function check(name, condition, detail) {
  if (condition) {
    ok += 1;
    return;
  }
  fail += 1;
  console.log(`FAIL ${name}${detail === undefined ? '' : `: ${detail}`}`);
}

const visits = steder.flatMap(place => place.besog.map(visit => ({ place: place.navn, visit })));
check('the data holds 121 visits', visits.length === 121, visits.length);

for (const { place, visit } of visits) {
  const bmo = rule.bmoScore(visit);
  const kit = rule.kitScore(visit);
  check(`bmoScore ${place} ${visit.dato}`, bmo === visit.bmo, `${bmo} against ${visit.bmo}`);
  check(`kitScore ${place} ${visit.dato}`, kit === visit.kit, `${kit} against ${visit.kit}`);
}

check('round half up: 5.5, 5, 5.5', rule.bmoScore({ bolle: 5.5, smor: 5.5, ost: 5 }) === 5.3);
check('a stored 7 still scores', rule.bmoScore({ bolle: 7, smor: 7, ost: 7 }) === 7);
check('all zero scores 0', rule.kitScore({ bolle: 0, smor: 0, ost: 0, kaffe: 0, sodt: 0 }) === 0);

const position = text => rule.parsePosition(text);
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const point = { lat: 55.69, lon: 12.55 };
check('position: "55.69, 12.55"', same(position('55.69, 12.55'), point));
check('position: "55.69,12.55"', same(position('55.69,12.55'), point));
check('position: "55.69 12.55"', same(position('55.69 12.55'), point));
check('position: decimal commas', same(position('55,69; 12,55'), point));
check('position: negative values', same(position('-33.86, 151.2'), { lat: -33.86, lon: 151.2 }));
check(
  'position: google maps at-link',
  same(position('https://www.google.com/maps/place/Rondo/@55.69,12.55,17z/data=!3m1'), point),
);
check(
  'position: google maps pin data',
  same(position('https://www.google.com/maps/place/x/data=!4m2!3d55.69!4d12.55'), point),
);
check('position: query link', same(position('https://maps.google.com/?q=55.69,12.55'), point));
check(
  'position: apple maps ll',
  same(position('https://maps.apple.com/?ll=55.69%2C12.55&z=15'), point),
);
check(
  'position: openstreetmap hash',
  same(position('https://www.openstreetmap.org/#map=17/55.69/12.55'), point),
);
check(
  'position: openstreetmap marker',
  same(position('https://www.openstreetmap.org/?mlat=55.69&mlon=12.55#map=15/55.69/12.55'), point),
);
check('position: geo uri', same(position('geo:55.69,12.55'), point));
check('position: a single number is not a position', position('55.69') === null);
check('position: a decimal comma number is not a position', position('12,55') === null);
check(
  'position: a space after the comma makes a pair',
  same(position('12, 55'), { lat: 12, lon: 55 }),
);
check('position: out of range', position('95.1, 12.55') === null && position('55.1, 190') === null);
check('position: junk', position('hej') === null && position('') === null);
check('position: a short link is not read', position('https://maps.app.goo.gl/abc123') === null);

const link = text => rule.normaliseLink(text)?.link ?? null;
check(
  'link: normalised from a bare address',
  link('instagram.com/p/C0G50WGM0pI') === 'https://www.instagram.com/p/C0G50WGM0pI/',
);
check(
  'link: query and tracking dropped',
  link('https://www.instagram.com/p/C0G50WGM0pI/?igsh=abc&utm=x') ===
    'https://www.instagram.com/p/C0G50WGM0pI/',
);
check(
  'link: a reel keeps its kind',
  rule.normaliseLink('http://instagram.com/reel/Cz1AbCdEf-_/')?.kind === 'reel' &&
    link('http://instagram.com/reel/Cz1AbCdEf-_/') ===
      'https://www.instagram.com/reel/Cz1AbCdEf-_/',
);
check(
  'link: with a user name in front',
  link('https://www.instagram.com/bollekortet/p/C0G50WGM0pI/') ===
    'https://www.instagram.com/p/C0G50WGM0pI/',
);
check('link: a profile is refused', link('https://www.instagram.com/bollekortet/') === null);
check('link: another site is refused', link('https://example.com/p/C0G50WGM0pI/') === null);
check('link: a too short code is refused', link('instagram.com/p/abc') === null);
check('link: junk is refused', link('hej') === null && link('') === null);

check('decimal: comma', rule.parseDecimal('35,5') === 35.5);
check('decimal: empty is null', rule.parseDecimal('  ') === null);
check('decimal: junk is NaN', Number.isNaN(rule.parseDecimal('1.234,5')));

const draft = () => ({
  sted: { id: 'a'.repeat(16) },
  karakterer: { bolle: 5.5, smor: 5.5, ost: 5, kaffe: 4, sodt: 5 },
  detaljer: {
    dato: rule.today(),
    ostetype: 'Vesterhavsost',
    pris: '35',
    prisKit: '108,50',
    link: 'instagram.com/p/C0G50WGM0pI',
    note: '',
  },
});
const fields = (value, step) => rule.validateStep(value, step).map(item => item.field);

check(
  'a complete draft has no problems',
  [1, 2, 3].every(step => fields(draft(), step).length === 0),
);
check('step 1: nothing chosen', same(fields({ ...draft(), sted: null }, 1), ['sted']));
check(
  'step 1: a new place needs name, district and position',
  same(fields({ ...draft(), sted: { ny: { navn: '', by: ' ', lat: '', lon: '' } } }, 1), [
    'navn',
    'by',
    'lat',
    'lon',
  ]),
);
check(
  'step 1: a new place, ranges',
  same(fields({ ...draft(), sted: { ny: { navn: 'X', by: 'Y', lat: '91', lon: '181' } } }, 1), [
    'lat',
    'lon',
  ]),
);
check(
  'step 1: a complete new place passes',
  fields({ ...draft(), sted: { ny: { navn: 'X', by: 'Y', lat: '55,69', lon: '12.55' } } }, 1)
    .length === 0,
);
const unset = draft();
unset.karakterer = { bolle: null, smor: 5, ost: 5.25, kaffe: 8, sodt: 0 };
check('step 2: unset, quarter and too high', same(fields(unset, 2), ['bolle', 'ost', 'kaffe']));
const stored = draft();
stored.karakterer = { bolle: 7, smor: 0, ost: 0.5, kaffe: 6.5, sodt: 7 };
check('step 2: 0, halves and 7 are allowed', fields(stored, 2).length === 0);
const bad = draft();
bad.detaljer = {
  dato: '2014-12-31',
  ostetype: 'x'.repeat(61),
  pris: '2001',
  prisKit: '1,234',
  link: 'hej',
  note: 'x'.repeat(3001),
};
check(
  'step 3: every field can be refused',
  same(fields(bad, 3), ['dato', 'ostetype', 'pris', 'prisKit', 'link', 'note']),
  fields(bad, 3),
);
const future = draft();
future.detaljer.dato = '2999-01-01';
check('step 3: a date far ahead is refused', same(fields(future, 3), ['dato']));
const impossible = draft();
impossible.detaljer.dato = '2026-02-30';
check('step 3: an impossible date is refused', same(fields(impossible, 3), ['dato']));
const free = draft();
free.detaljer = { ...free.detaljer, ostetype: '', pris: '', prisKit: '', link: '' };
check('step 3: the optional fields can be empty', fields(free, 3).length === 0);

const body = rule.visitBody(draft(), 'b'.repeat(32));
check(
  'visit body: values and normalised link',
  body.uid === 'b'.repeat(32) &&
    body.bolle === 5.5 &&
    body.pris === 35 &&
    body.prisKit === 108.5 &&
    body.link === 'https://www.instagram.com/p/C0G50WGM0pI/' &&
    body.note === null,
  JSON.stringify(body),
);
check(
  'place body: trimmed, numbers, bun',
  same(rule.placeBody({ navn: ' X ', by: 'Y', lat: '55,5', lon: '12', bun: 4 }), {
    navn: 'X',
    by: 'Y',
    lat: 55.5,
    lon: 12,
    bun: 4,
  }),
);

console.log(`ok ${ok}, fail ${fail}`);
process.exit(fail === 0 ? 0 : 1);
