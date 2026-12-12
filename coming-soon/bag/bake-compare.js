const scorePart = value => value.toFixed(1).replace('.', ',');

export const formatScore = scorePart;

const latestFullVisit = place =>
  place.besog.find(v => [v.bolle, v.smor, v.ost].every(x => typeof x === 'number'));

export const closestPlaces = (mine, places, count = 3) =>
  places
    .filter(place => !place.lukket)
    .map(place => ({ place, visit: latestFullVisit(place) }))
    .filter(entry => entry.visit)
    .map(({ place, visit }) => ({
      slug: place.slug,
      name: place.navn,
      area: place.by,
      bolle: visit.bolle,
      smor: visit.smor,
      ost: visit.ost,
      total: visit.bmo,
      distance: Math.hypot(visit.bolle - mine.bolle, visit.smor - mine.smor, visit.ost - mine.ost),
    }))
    .sort((a, b) => a.distance - b.distance || a.name.localeCompare(b.name, 'da'))
    .slice(0, count);

export const shareText = (scores, url) =>
  `Min bolle fik ${scorePart(scores.total)} i Bollesimulatoren: bolle ${scorePart(scores.bolle)}, ` +
  `smør ${scorePart(scores.smor)}, ost ${scorePart(scores.ost)}. Bag din egen: ${url}`;
