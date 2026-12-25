import { steder } from '../../site/kort/steder.js';
import {
  LANDING_SLOTS,
  NICHES_PER_TURN,
  RISE_PER_TURN,
  layoutTower,
} from '../../site/taarnet/scene/layout.js';
import { CHEESE_KINDS, towerFrom } from '../../site/taarnet/tower-data.js';

let ok = 0;
let fail = 0;
const check = (name, passed, info = '') => {
  if (passed) ok++;
  else {
    fail++;
    console.log('FAIL', name, info);
  }
};
const near = (a, b) => Math.abs(a - b) < 1e-9;

const visit = patch => ({
  dato: '2024-01-01',
  bolle: 4,
  smor: 4,
  ost: 4,
  bmo: 4,
  ostetype: null,
  pris: 30,
  link: 'https://www.instagram.com/p/test/',
  ...patch,
});
const place = (slug, visits, patch = {}) => ({
  navn: `Sted ${slug}`,
  slug,
  by: 'Nørrebro',
  besog: visits,
  ...patch,
});

const tower = towerFrom(steder);
const { niches, landings } = tower;
check('one niche per place', niches.length === steder.length, niches.length);
check(
  'niches carry their own index',
  niches.every((niche, i) => niche.index === i),
);
check(
  'totals never fall along the ramp',
  niches.every((niche, i) => i === 0 || niche.total >= niches[i - 1].total),
);
check(
  'the lowest stands by the door and the best at the top',
  niches[0].total === Math.min(...niches.map(n => n.total)) &&
    niches.at(-1).total === Math.max(...niches.map(n => n.total)),
);
check('slugs are unique', new Set(niches.map(n => n.slug)).size === niches.length);
const fields =
  'index slug name area total bun butter cheese cheeseType price date link closed earlier sculpture';
check(
  'every niche has the fixed fields',
  niches.every(niche => fields.split(' ').every(field => field in niche)),
);
check(
  'sculpture values stay between 0 and 1',
  niches.every(({ sculpture }) =>
    [sculpture.height, sculpture.butter, sculpture.cheese].every(v => v >= 0 && v <= 1),
  ),
);
check(
  'sculpture seed is a whole number that follows the slug',
  niches.every(({ sculpture }) => Number.isInteger(sculpture.seed) && sculpture.seed >= 0) &&
    towerFrom(steder).niches.every(
      (niche, i) => niche.sculpture.seed === niches[i].sculpture.seed,
    ) &&
    new Set(niches.map(({ sculpture }) => sculpture.seed % 4)).size === 4,
);
check(
  'sculpture kind points into the cheese palette',
  niches.every(
    ({ sculpture }) =>
      Number.isInteger(sculpture.kind) &&
      sculpture.kind >= 0 &&
      sculpture.kind < CHEESE_KINDS.length,
  ),
);
check(
  'holes and tag are booleans',
  niches.every(
    ({ sculpture }) => typeof sculpture.holes === 'boolean' && typeof sculpture.tag === 'boolean',
  ),
);
check(
  'the source list is left as it was',
  steder.every(p => !('index' in p)),
);

const ties = towerFrom([
  place('b', [visit({ bmo: 3.5, dato: '2024-05-01' })]),
  place('c', [visit({ bmo: 3.5, dato: '2023-02-01' })]),
  place('a', [visit({ bmo: 3.5, dato: '2024-05-01' })]),
  place('z', [visit({ bmo: 1.2 })]),
]).niches.map(n => n.slug);
check('ties: older review first, then slug', ties.join() === 'z,c,a,b', ties.join());

const stepped = towerFrom([
  place('a', [visit({ bmo: 0.8 })]),
  place('b', [visit({ bmo: 2.0 })]),
  place('c', [visit({ bmo: 2.9 })]),
  place('d', [visit({ bmo: 4.1 })]),
  place('e', [visit({ bmo: 4.1, dato: '2020-01-01' })]),
  place('f', [visit({ bmo: 5.8 })]),
]);
check(
  'landings: the first niche at each new whole score',
  JSON.stringify(stepped.landings) ===
    JSON.stringify([
      { score: 2, index: 1 },
      { score: 4, index: 3 },
      { score: 5, index: 5 },
    ]),
  JSON.stringify(stepped.landings),
);
check('a landing at 4 opens with the older of two equal reviews', stepped.niches[3].slug === 'e');
check(
  'no landing at the door',
  stepped.landings.every(l => l.index > 0),
);
check(
  'a score nobody has gets no landing',
  !stepped.landings.some(l => l.score === 3 || l.score === 1),
);
check(
  'real data: landings rise and point at the first niche of their score',
  landings.length > 0 &&
    landings.every(
      (l, i) =>
        Math.floor(niches[l.index].total) === l.score &&
        niches[l.index - 1].total < l.score &&
        (i === 0 || l.score > landings[i - 1].score),
    ),
);

const sculpture = v => towerFrom([place('x', [visit(v)])]).niches[0].sculpture;
const low = sculpture({ bolle: 0, smor: 0, ost: 0 });
const high = sculpture({ bolle: 6, smor: 7, ost: 6 });
check(
  'grades of 0 give the flattest bun',
  low.height === 0 && low.butter === 0 && low.cheese === 0,
);
check(
  'grades of 6 and 7 both give the fullest',
  high.height === 1 && high.butter === 1 && high.cheese === 1,
);
check('a grade in the middle sits in the middle', near(sculpture({ bolle: 3 }).height, 0.5));
check(
  'missing grades count as 0',
  sculpture({ bolle: null, smor: undefined }).height === 0 &&
    sculpture({ bolle: null, smor: undefined }).butter === 0,
);
check('no price: no tag', sculpture({ pris: null }).tag === false && sculpture({}).tag === true);
const untyped = sculpture({ ostetype: null });
check('no cheese type: the plain slice without holes', untyped.kind === 0 && !untyped.holes);
const kind = type => CHEESE_KINDS[sculpture({ ostetype: type }).kind];
check('Vesterhavsost has its own colour', kind('Vesterhavsost fra Thise') === 'vesterhav');
check('Gammel knas is an aged cheese', kind('Gammel knas fra Arla Unika') === 'aged');
check('Comté is an alpine cheese', kind('Comté') === 'alpine');
check('Vegansk ost is its own kind', kind('Vegansk ost') === 'vegan');
check('an unknown named cheese is a mild one', kind('Ost fra Søbo') === 'mild');
check(
  'holes only where the cheese has them',
  sculpture({ ostetype: 'Emmenthaler' }).holes &&
    sculpture({ ostetype: 'Danbo' }).holes &&
    !sculpture({ ostetype: 'Comté' }).holes,
);

const twice = towerFrom([
  place('to', [visit({ bmo: 5.3, dato: '2023-11-27' }), visit({ bmo: 2.7, dato: '2022-02-20' })]),
]).niches[0];
check('two visits: the latest sets the place on the ramp', twice.total === 5.3);
check(
  'two visits: the earlier one is kept with date and total',
  twice.earlier.length === 1 &&
    twice.earlier[0].date === '2022-02-20' &&
    twice.earlier[0].total === 2.7,
);
check('two visits: a smaller bun stands behind', near(twice.sculpture.earlier, 2.7 / 6));
check('one visit: no bun behind', sculpture({}).earlier === null);
const rondo = niches.find(n => n.slug === 'rondo');
check('real data: Rondo has an earlier visit', rondo.earlier.length === 1 && rondo.total === 5.3);

const closed = towerFrom([place('lukket', [visit({})], { lukket: true })]).niches[0];
check('a closed place is marked and gets a cloth', closed.closed && closed.sculpture.cloth);
check('an open place has no cloth', !sculpture({}).cloth && !niches.find(n => !n.closed).closed);
check('real data: the closed places are in the tower', niches.filter(n => n.closed).length === 2);

const grown = towerFrom([...steder, place('ny', [visit({ bmo: 4.4, dato: '2026-12-20' })])]);
check('one more review makes one more niche', grown.niches.length === niches.length + 1);
const added = grown.niches.findIndex(n => n.slug === 'ny');
check(
  'the new niche stands between its neighbours',
  grown.niches[added - 1].total <= 4.4 && grown.niches[added + 1].total >= 4.4,
);

const layout = layoutTower(niches.length, landings);
check('sixteen niches a turn', NICHES_PER_TURN === 16);
check('slot 0 is the door', layout.indexAt(0) === -1 && layout.at(0).y === 0);
check('the first niche stands at slot 1', layout.slotOf(0) === 1 && layout.indexAt(1) === 0);
check(
  'every niche has its own slot, in order',
  niches.every(
    (n, i) =>
      layout.indexAt(layout.slotOf(i)) === i &&
      (i === 0 || layout.slotOf(i) > layout.slotOf(i - 1)),
  ),
);
check(
  'the top is one slot past the best niche',
  layout.topSlot === layout.slotOf(niches.length - 1) + 1 && layout.indexAt(layout.topSlot) === -1,
);
check(
  'slots: door, niches and two per landing',
  layout.topSlot === 1 + niches.length + LANDING_SLOTS * landings.length,
  layout.topSlot,
);
check(
  'a landing sits right before the niche that opens its score',
  landings.every(
    (l, i) =>
      layout.landings[i].score === l.score &&
      layout.landings[i].slot === layout.slotOf(l.index) - LANDING_SLOTS &&
      layout.indexAt(layout.landings[i].slot) === -1 &&
      layout.indexAt(layout.landings[i].slot + 1) === -1,
  ),
);
check(
  'a landing is flat',
  layout.landings.every(
    ({ slot }) =>
      near(layout.at(slot - 0.5).y, layout.at(slot + 1.5).y) && layout.onFlat(slot + 0.5),
  ),
);
check(
  'the ramp never goes down',
  Array.from({ length: layout.topSlot * 4 }, (_, i) => i / 4).every(
    s => layout.at(s + 0.25).y >= layout.at(s).y,
  ),
);
check(
  'the ramp rises one sixteenth of a turn per slot between landings',
  near(layout.at(1.5).y - layout.at(0.5).y, RISE_PER_TURN / NICHES_PER_TURN),
);
check(
  'a slot is a sixteenth of a turn round',
  near(layout.at(16).angle, Math.PI * 2) && near(layout.at(4).angle, Math.PI / 2),
);
check('turns follow from the slots', near(layout.turns, layout.topSlot / NICHES_PER_TURN));
check(
  'the platform is flat',
  near(layout.at(layout.topSlot).y, layout.at(layout.topSlot - 1).y) &&
    near(layout.at(layout.topSlot + 3).y, layout.at(layout.topSlot).y),
);
check(
  'slots outside the tower hold no niche',
  layout.indexAt(-3) === -1 && layout.indexAt(999) === -1,
);
check('an unknown niche has no slot', layout.slotOf(999) === -1);
const taller = layoutTower(grown.niches.length, grown.landings);
check('one more review makes the tower one slot taller', taller.topSlot === layout.topSlot + 1);
const bare = layoutTower(0, []);
check('an empty tower is a door and a platform', bare.topSlot === 1 && bare.at(1).y === 0);

console.log(`taarnet_data: ok ${ok}, fail ${fail}`);
console.log(
  `${niches.length} niches, landings at ${landings.map(l => l.score).join(', ')}, top slot ${layout.topSlot}, ${layout.turns.toFixed(2)} turns, ${layout.at(layout.topSlot).y.toFixed(1)} high`,
);
process.exit(fail ? 1 : 0);
