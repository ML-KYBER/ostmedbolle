import { COPENHAGEN_CENTRE, DISTRICTS, distanceInMeters } from '../kort/js/places/places.js';
import { priser, senesteMaaned } from './data.js';
import { seriesValueAt, wilsonInterval } from './stats.js';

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

const byDate = (a, b) => {
  if (a.dato < b.dato) return -1;
  return a.dato > b.dato ? 1 : 0;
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
    .sort(byDate);

const TIE_TOLERANCE = 1e-9;

const movedPrice = (price, fromMonth, toMonth, series) => {
  const from = seriesValueAt(series, fromMonth),
    to = seriesValueAt(series, toMonth);
  return from === to ? price : (price * to) / from;
};

const verdictOf = (price, q1, q3) => {
  if (price <= q1) return { verdict: 'godt', verdictText: 'Et godt køb.' };
  if (price >= q3) return { verdict: 'dyr', verdictText: 'Det var en dyr en.' };
  return { verdict: 'almindeligt', verdictText: 'Helt almindeligt.' };
};

const positionOf = (below, equal, above) => {
  if (!below && !equal) return 'billigst';
  return !above && !equal ? 'dyrest' : 'midt';
};

export const priceVerdict = (
  price,
  visits,
  { month = senesteMaaned, series = priser.brod.data } = {},
) => {
  const n = visits.length;
  if (!n) return null;
  const prices = visits.map(visit => movedPrice(visit.pris, visit.dato.slice(0, 7), month, series));
  let below = 0,
    equal = 0;
  for (const p of prices)
    if (Math.abs(p - price) < TIE_TOLERANCE) equal++;
    else if (p < price) below++;
  const above = n - below - equal,
    cheaper = below + equal / 2,
    dearer = above + equal / 2,
    cheaperInterval = wilsonInterval(cheaper, n),
    q1 = quartile(prices, 0.25),
    q3 = quartile(prices, 0.75),
    cheaperPct = Math.round((cheaper / n) * 100);
  return {
    n,
    price,
    month,
    prices,
    below,
    equal,
    above,
    percentile: cheaper / n,
    cheaperShare: cheaper / n,
    dearerShare: dearer / n,
    cheaperPct,
    dearerPct: 100 - cheaperPct,
    cheaperInterval: { lower: cheaperInterval.lower, upper: cheaperInterval.upper },
    dearerInterval: { lower: 1 - cheaperInterval.upper, upper: 1 - cheaperInterval.lower },
    margin: Math.max(1, Math.round(((cheaperInterval.upper - cheaperInterval.lower) / 2) * 100)),
    q1,
    median: median(prices),
    q3,
    ...verdictOf(price, q1, q3),
    position: positionOf(below, equal, above),
  };
};
