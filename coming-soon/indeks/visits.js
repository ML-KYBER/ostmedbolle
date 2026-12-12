import { COPENHAGEN_CENTRE, DISTRICTS, distanceInMeters } from '../kort/js/places.js';

const areaOf = place => {
  if (DISTRICTS.includes(place.by)) return place.by;
  if (distanceInMeters(place, COPENHAGEN_CENTRE) < 15000) return 'Resten af KBH';
  if (place.by === 'Aarhus') return 'Aarhus';
  if (place.lat > 54.5 && place.lat < 57.8 && place.lon > 8 && place.lon < 15.2)
    return 'Resten af Danmark';
  return null;
};

const sorted = values => [...values].sort((a, b) => a - b);

export const median = values => {
  const s = sorted(values),
    n = s.length;
  return n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2;
};

export const quartile = (values, p) => {
  const s = sorted(values),
    h = p * (s.length + 1),
    lo = Math.floor(h);
  if (lo < 1) return s[0];
  if (lo >= s.length) return s[s.length - 1];
  return s[lo - 1] + (h - lo) * (s[lo] - s[lo - 1]);
};

export const pricedVisits = places =>
  places
    .flatMap(place => {
      const omr = areaOf(place);
      if (!omr) return [];
      return place.besog
        .filter(visit => visit.pris != null)
        .map(({ dato, pris, bmo, prisKit }) => ({
          navn: place.navn,
          slug: place.slug,
          by: place.by,
          omr,
          dato,
          pris,
          bmo,
          prisKit,
        }));
    })
    .sort((a, b) => (a.dato < b.dato ? -1 : a.dato > b.dato ? 1 : 0));
