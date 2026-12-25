import { COPENHAGEN_CENTRE, distanceInMeters } from '../kort/js/places/geography.js';
import { storage } from '../assets/js/core/utils.js';

export const WEEKDAYS = ['mandag', 'tirsdag', 'onsdag', 'torsdag', 'fredag', 'lørdag', 'søndag'];

const COUNTRY_OF_TOWN = {
  Rom: 'Italien',
  Nuuk: 'Grønland',
  Dunkerque: 'Frankrig',
  Paris: 'Frankrig',
  Berlin: 'Tyskland',
  Oaxaca: 'Mexico',
  Bali: 'Indonesien',
};

const readJson = key => {
  try {
    return JSON.parse(storage.get(key));
  } catch {
    return null;
  }
};

const weekdayOf = date => (new Date(`${date}T12:00:00`).getDay() + 6) % 7;

const countBy = (items, keyOf) =>
  items.reduce((counts, item) => {
    const key = keyOf(item);
    counts[key] = (counts[key] || 0) + 1;
    return counts;
  }, {});

const mostFirst = counts => Object.entries(counts).sort((a, b) => b[1] - a[1]);

const cheeseName = type => (/vesterhavs/i.test(type) ? 'Vesterhavsost' : type);

const allVisits = places =>
  places.flatMap(place =>
    place.besog.map(visit => ({
      ...visit,
      navn: place.navn,
      by: place.by,
      slug: place.slug,
      lat: place.lat,
      lon: place.lon,
      bun: place.bun,
    })),
  );

const historyOf = visits => {
  const first = visits.reduce((a, b) => (b.dato < a.dato ? b : a));
  const again = visits
    .filter(visit => visit.slug === first.slug && visit.dato > first.dato)
    .sort((a, b) => a.dato.localeCompare(b.dato))[0];
  const perYear = Object.entries(countBy(visits, visit => visit.dato.slice(0, 4))).sort();
  return {
    first,
    again,
    perYear,
    record: perYear.reduce((a, b) => (b[1] > a[1] ? b : a)),
    firstYear: perYear[0][0],
    lastYear: perYear.at(-1)[0],
  };
};

const pricesOf = visits => {
  const priced = visits.filter(visit => visit.pris != null);
  return {
    priced,
    spent: priced.reduce((sum, visit) => sum + visit.pris, 0),
    spentOnEverything: visits
      .filter(visit => visit.prisKit != null)
      .reduce((sum, visit) => sum + visit.prisKit, 0),
    cheapest: priced.reduce((a, b) => (b.pris < a.pris ? b : a)),
    dearest: priced.reduce((a, b) => (b.pris > a.pris ? b : a)),
  };
};

const favouritesOf = visits => {
  const weekdays = WEEKDAYS.map(
    (_, day) => visits.filter(visit => weekdayOf(visit.dato) === day).length,
  );
  return {
    towns: mostFirst(countBy(visits, visit => visit.by)),
    weekdays,
    favouriteDay: weekdays.indexOf(Math.max(...weekdays)),
    cheeses: mostFirst(
      countBy(
        visits.filter(visit => visit.ostetype),
        visit => cheeseName(visit.ostetype),
      ),
    ),
  };
};

const scoresOf = visits => {
  const scored = visits.filter(visit => visit.bmo != null);
  const top = Math.max(...scored.map(visit => visit.bmo));
  const bottom = Math.min(...scored.map(visit => visit.bmo));
  return {
    top,
    best: scored.filter(visit => visit.bmo === top),
    bottom,
    worst: scored.find(visit => visit.bmo === bottom),
  };
};

const farthestOf = visits => {
  const farthest = visits.reduce((a, b) =>
    distanceInMeters(COPENHAGEN_CENTRE, b) > distanceInMeters(COPENHAGEN_CENTRE, a) ? b : a,
  );
  return { farthest, kilometres: distanceInMeters(COPENHAGEN_CENTRE, farthest) / 1000 };
};

const ownRatings = places =>
  Object.entries(readJson('bmo-bedom') || {})
    .map(([slug, rating]) => ({ ...rating, sted: places.find(place => place.slug === slug) }))
    .filter(rating => rating.sted && rating.bmo != null)
    .sort((a, b) => b.bmo - a.bmo);

export const collectFacts = places => {
  const visits = allVisits(places);
  return {
    count: visits.length,
    placeCount: places.length,
    countries: new Set(places.map(place => COUNTRY_OF_TOWN[place.by] || 'Danmark')).size,
    ...historyOf(visits),
    ...pricesOf(visits),
    ...favouritesOf(visits),
    ...scoresOf(visits),
    ...farthestOf(visits),
    quizType: readJson('bmo-bolletype'),
    ratings: ownRatings(places),
  };
};
