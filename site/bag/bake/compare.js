export const SCORE_LABELS = [
  ['Bolle', 'bolle'],
  ['Smør', 'smor'],
  ['Ost', 'ost'],
  ['I alt', 'total'],
];

export const formatScore = value => value.toFixed(1).replace('.', ',');

const latestFullVisit = place =>
  place.besog.find(visit =>
    [visit.bolle, visit.smor, visit.ost].every(score => typeof score === 'number'),
  );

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
  `Min bolle fik ${formatScore(scores.total)} i Bollesimulatoren: bolle ${formatScore(scores.bolle)}, ` +
  `smør ${formatScore(scores.smor)}, ost ${formatScore(scores.ost)}. Bag din egen: ${url}`;
