import { inOrder, median } from '../assets/js/core/numbers.js';
import { ABROAD, areaOf } from '../assets/js/places/geography.js';
import { priser, senesteMaaned } from './data.js';
import { quantile, seriesValueAt, wilsonInterval } from './stats.js';

export const pricedVisits = places =>
  places
    .flatMap(place => {
      const omr = areaOf(place);
      if (omr === ABROAD) return [];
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
    .sort((a, b) => inOrder(a.dato, b.dato));

const TIE_TOLERANCE = 1e-9;

const movedPrice = (price, fromMonth, toMonth, series) => {
  const from = seriesValueAt(series, fromMonth);
  const to = seriesValueAt(series, toMonth);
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
  let below = 0;
  let equal = 0;
  for (const p of prices)
    if (Math.abs(p - price) < TIE_TOLERANCE) equal++;
    else if (p < price) below++;
  const above = n - below - equal;
  const cheaper = below + equal / 2;
  const dearer = above + equal / 2;
  const cheaperInterval = wilsonInterval(cheaper, n);
  const q1 = quantile(prices, 0.25);
  const q3 = quantile(prices, 0.75);
  const cheaperPct = Math.round((cheaper / n) * 100);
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
