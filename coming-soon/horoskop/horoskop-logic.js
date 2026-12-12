import {
  CHEESES,
  DISTRICTS,
  INTROS,
  MOODS,
  PRICE_LINES,
  PRICE_STEPS,
  SIGNS,
} from './horoskop-data.js';

const DAY_MS = 86400000;
const DICE_SIDES = 6;
const FALLBACK_STEP = 10;
const DATE_PARTS = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Europe/Copenhagen',
  year: 'numeric',
  month: 'numeric',
  day: 'numeric',
});
const DATE_LABEL = new Intl.DateTimeFormat('da-DK', {
  day: 'numeric',
  month: 'long',
  timeZone: 'UTC',
});

export const hashOf = text => {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) hash = Math.imul(hash ^ text.charCodeAt(i), 0x01000193);
  hash ^= hash >>> 15;
  hash = Math.imul(hash, 0x2c1b3c6d);
  hash ^= hash >>> 12;
  hash = Math.imul(hash, 0x297a2d39);
  return (hash ^ (hash >>> 15)) >>> 0;
};

export const copenhagenDay = (now = new Date()) => {
  const parts = Object.fromEntries(
    DATE_PARTS.formatToParts(now).map(part => [part.type, Number(part.value)]),
  );
  return Date.UTC(parts.year, parts.month - 1, parts.day) / DAY_MS;
};

export const dayLabel = day => DATE_LABEL.format(new Date(day * DAY_MS));

const gcd = (a, b) => (b ? gcd(b, a % b) : a);

const coprimeFrom = (start, size) => {
  let value = start;
  while (gcd(value, size) !== 1) value++;
  return value;
};

const pick = (size, signId, part, day) => {
  if (size < 2) return 0;
  const step = coprimeFrom(1 + (hashOf(`step:${part}`) % (size - 1)), size);
  const spread = coprimeFrom(1 + (hashOf(`spread:${part}`) % (size - 1)), size);
  const index = Math.max(
    0,
    SIGNS.findIndex(sign => sign.id === signId),
  );
  return (hashOf(`offset:${part}`) + index * spread + day * step) % size;
};

export const placePool = places =>
  places
    .filter(place => !place.lukket && DISTRICTS.includes(place.by) && place.besog[0]?.pris != null)
    .sort((a, b) => (a.slug < b.slug ? -1 : 1));

export const priceLimit = price => {
  const limit = PRICE_STEPS.find(step => step > price);
  return limit ?? (Math.floor(price / FALLBACK_STEP) + 1) * FALLBACK_STEP;
};

export const horoscope = (signId, day, places) => {
  const pool = placePool(places);
  const place = pool[pick(pool.length, signId, 'sted', day)];
  const limit = place ? priceLimit(place.besog[0].pris) : PRICE_STEPS[0];
  return {
    signId,
    day,
    mood: MOODS[pick(MOODS.length, signId, 'humoer', day)],
    intro: INTROS[pick(INTROS.length, signId, 'intro', day)],
    place,
    limit,
    price: PRICE_LINES[pick(PRICE_LINES.length, signId, 'pris', day)].replace('{n}', String(limit)),
    cheese: CHEESES[pick(CHEESES.length, signId, 'ost', day)],
    district: DISTRICTS[pick(DISTRICTS.length, signId, 'bydel', day)],
    number: (hashOf(`${signId}:tal:${day}`) % DICE_SIDES) + 1,
  };
};

export const signById = id => SIGNS.find(sign => sign.id === id) ?? null;

export const shareText = (reading, url) => {
  const sign = signById(reading.signId);
  return [
    `Bollehoroskop for ${sign.name}, ${dayLabel(reading.day)}:`,
    reading.mood,
    `${reading.intro} ${reading.place.navn}. ${reading.price}`,
    `Heldig bydel: ${reading.district}. Heldigt tal: ${reading.number}.`,
    `Find dit: ${url}`,
  ].join('\n');
};
