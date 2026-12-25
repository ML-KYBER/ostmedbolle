import { DISTRICTS, areaOf } from '../kort/js/places/places.js';

export const REST_OF_DENMARK = 'Resten af Danmark';
export const WORLD = 'Verden';
export const PRICE_CLASSES = ['floede', 'ost', 'orange', 'skorpe', 'ukendt'];

const MIN_RING_RADIUS = 13;
const RING_GAP = 9;
const PLANET_SPACING = 4.6;
const TOUR_LENGTH = 10;

const groupOf = place =>
  DISTRICTS.includes(place.by) ? place.by : areaOf(place) === 'Udlandet' ? WORLD : REST_OF_DENMARK;

export const priceClassOf = price =>
  price == null
    ? 'ukendt'
    : price < 30
      ? 'floede'
      : price < 40
        ? 'ost'
        : price < 50
          ? 'orange'
          : 'skorpe';

export const radiusOf = score => 0.4 + ((Math.min(6, Math.max(2, score)) - 2) / 4) * 1.0;

export const scoreText = score => score.toFixed(1).replace('.', ',');

export const priceText = price =>
  price == null ? 'ikke oplyst' : `${String(price).replace('.', ',')} kr.`;

export const dateText = date =>
  new Intl.DateTimeFormat('da-DK', { dateStyle: 'long' }).format(new Date(`${date}T12:00:00`));

const hashOf = text => [...text].reduce((sum, char) => (sum * 31 + char.charCodeAt(0)) >>> 0, 7);

const planetOf = (place, ringIndex) => {
  const visit = place.besog[0],
    seed = hashOf(place.slug);
  return {
    slug: place.slug,
    name: place.navn,
    district: place.by,
    closed: Boolean(place.lukket),
    score: visit.bmo,
    price: visit.pris ?? null,
    priceClass: priceClassOf(visit.pris ?? null),
    cheese: visit.ostetype ?? null,
    date: visit.dato,
    instagram: visit.link ?? null,
    moons: place.besog.length - 1,
    radius: radiusOf(visit.bmo),
    ringIndex,
    angle: 0,
    height: ((seed % 1000) / 1000 - 0.5) * 3,
    variant: seed % 2,
    spin: 0.08 + ((seed >> 4) % 100) / 700,
  };
};

export const buildGalaxy = places => {
  const scored = places.filter(place => place.besog[0]?.bmo != null),
    groups = new Map();
  for (const place of scored) {
    const name = groupOf(place);
    if (!groups.has(name)) groups.set(name, []);
    groups.get(name).push(place);
  }
  const districts = DISTRICTS.filter(name => groups.has(name)).sort(
      (a, b) => groups.get(b).length - groups.get(a).length || a.localeCompare(b, 'da'),
    ),
    order = [...districts, ...[REST_OF_DENMARK, WORLD].filter(name => groups.has(name))],
    rings = [],
    planets = [];
  let previous = MIN_RING_RADIUS - RING_GAP;
  order.forEach((name, ringIndex) => {
    const members = groups.get(name),
      radius = Math.max(previous + RING_GAP, (members.length * PLANET_SPACING) / (2 * Math.PI)),
      first = planets.length;
    members.forEach((place, i) => {
      const planet = planetOf(place, ringIndex);
      planet.angle = (i / members.length) * Math.PI * 2 + ringIndex * 0.9;
      planets.push(planet);
    });
    rings.push({
      name,
      radius,
      speed: 0.045 / (1 + ringIndex * 0.55),
      first,
      count: members.length,
    });
    previous = radius;
  });
  return { rings, planets, outer: previous };
};

export const searchPlanets = (planets, query, limit = 6) => {
  const needle = query.trim().toLocaleLowerCase('da');
  if (!needle) return [];
  return planets
    .map(planet => ({ planet, at: planet.name.toLocaleLowerCase('da').indexOf(needle) }))
    .filter(match => match.at >= 0)
    .sort(
      (a, b) =>
        (a.at > 0) - (b.at > 0) ||
        a.planet.name.length - b.planet.name.length ||
        a.planet.name.localeCompare(b.planet.name, 'da'),
    )
    .slice(0, limit)
    .map(match => match.planet);
};

export const tourOrder = planets =>
  planets
    .map((planet, index) => index)
    .sort((a, b) => planets[b].score - planets[a].score || a - b)
    .slice(0, TOUR_LENGTH);
