import assert from 'node:assert/strict';
import { steder } from '../coming-soon/kort/steder.js';
import {
  CHEESES,
  DISTRICTS,
  INTROS,
  MOODS,
  PRICE_LINES,
  SIGNS,
  TYPE_TO_SIGN,
} from '../coming-soon/horoskop/horoskop-data.js';
import {
  copenhagenDay,
  horoscope,
  placePool,
  priceLimit,
  shareText,
} from '../coming-soon/horoskop/horoskop-logic.js';

let ok = 0;
const check = (name, condition) => {
  assert.ok(condition, name);
  ok++;
};

const base = copenhagenDay(new Date('2026-12-12T10:00:00Z'));
check('twelve signs', SIGNS.length === 12);
check('sign ids unique', new Set(SIGNS.map(sign => sign.id)).size === 12);
check(
  'quiz types map to signs',
  Object.values(TYPE_TO_SIGN).every(id => SIGNS.some(sign => sign.id === id)) &&
    new Set(SIGNS.map(sign => sign.type)).size === 6,
);
for (const [name, list] of Object.entries({ MOODS, INTROS, PRICE_LINES, CHEESES, DISTRICTS })) {
  check(`${name} has at least 12 variants`, list.length >= 12);
  check(`${name} entries unique`, new Set(list).size === list.length);
}
check('place pool is large', placePool(steder).length >= 30);
check(
  'Copenhagen date rolls at local midnight',
  copenhagenDay(new Date('2026-12-12T22:59:00Z')) === base &&
    copenhagenDay(new Date('2026-12-12T23:01:00Z')) === base + 1,
);

for (const sign of SIGNS) {
  const first = horoscope(sign.id, base, steder);
  const again = horoscope(sign.id, base, steder);
  check(`${sign.id} deterministic`, JSON.stringify(first) === JSON.stringify(again));
  for (const part of ['mood', 'intro', 'price', 'cheese', 'district']) {
    check(`${sign.id} ${part} present`, typeof first[part] === 'string' && first[part].length > 3);
  }
  check(`${sign.id} place and number`, first.place.slug && first.number >= 1 && first.number <= 6);
  for (const part of ['mood', 'intro', 'price', 'cheese', 'district']) {
    const week = new Set();
    for (let d = 0; d < 7; d++) week.add(horoscope(sign.id, base + d, steder)[part]);
    check(`${sign.id} ${part} differs across a week`, week.size === 7);
  }
  const places = new Set();
  for (let d = 0; d < 7; d++) places.add(horoscope(sign.id, base + d, steder).place.slug);
  check(`${sign.id} place differs across a week`, places.size === 7);
  for (let d = 0; d < 60; d++) {
    const reading = horoscope(sign.id, base + d, steder);
    const price = reading.place.besog[0].pris;
    check(`${sign.id} day ${d} price omen above place price`, reading.limit > price);
    check(
      `${sign.id} day ${d} omen text carries the limit`,
      reading.price.includes(`${reading.limit} kr`),
    );
    check(`${sign.id} day ${d} place open`, !reading.place.lukket);
  }
}

const sameDay = new Set(SIGNS.map(sign => horoscope(sign.id, base, steder).mood));
check('signs differ on one day', sameDay.size === 12);
check(
  'priceLimit above price',
  priceLimit(39) === 40 && priceLimit(40) === 45 && priceLimit(95) === 100,
);
const text = shareText(horoscope('rundstykket', base, steder), 'https://x.test/');
check(
  'share text complete',
  text.includes('Rundstykket') && text.includes('12. december') && text.includes('https://x.test/'),
);
check(
  'no em dash or caps divider in copy',
  ![...MOODS, ...INTROS, ...PRICE_LINES, ...CHEESES].some(line => /—| · /.test(line)),
);

const lonely = horoscope(
  'hveden',
  base,
  steder.filter(place => place.slug === steder[0].slug),
);
check(
  'one-place and empty lists do not throw',
  typeof lonely.mood === 'string' && horoscope('hveden', base, []).place == null,
);
console.log(`horoskop_logic: ok ${ok}, fail 0`);
