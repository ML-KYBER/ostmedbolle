import {
  deflate,
  median,
  medianInterval,
  newcombeInterval,
  quantile,
  spearman,
  wilsonInterval,
  yearOf,
} from './stats.js';
import { periodsOf, timeDummyIndex, trendGrowth } from './hedonic.js';
import { priser } from './data.js';

export const SENSITIVITY_LIMIT = 55;
export const ENOUGH_VISITS = 10;
export const FEW_IN_AREA = 5;
export const SERIES = Object.keys(priser);

const BANDS = [
  ['Under 30\u00a0kr.', 'under 30\u00a0kr.', 0, 30],
  ['30-34\u00a0kr.', '30-34\u00a0kr.', 30, 35],
  ['35-39\u00a0kr.', '35-39\u00a0kr.', 35, 40],
  ['40-49\u00a0kr.', '40-49\u00a0kr.', 40, 50],
  ['Fra 50\u00a0kr.', '50\u00a0kr. eller mere', 50, Infinity],
];

const seriesMean = (key, year) => {
  const values = Object.entries(priser[key].data)
    .filter(([month]) => month.startsWith(year))
    .map(([, value]) => value);
  return values.length ? values.reduce((s, v) => s + v, 0) / values.length : null;
};

const yearsOf = (visits, cpi) =>
  [...new Set(visits.map(v => yearOf(v.dato)))]
    .sort((a, b) => a - b)
    .map(year => {
      const inYear = visits.filter(v => yearOf(v.dato) === year);
      const prices = inYear.map(v => v.pris);
      const kits = inYear.map(v => v.prisKit).filter(x => x != null);
      return {
        year,
        n: inYear.length,
        median: median(prices),
        interval: medianInterval(prices),
        min: Math.min(...prices),
        max: Math.max(...prices),
        realMedian: median(inYear.map(v => deflate(v.pris, v.dato, cpi))),
        kit: kits.length ? median(kits) : null,
        kitN: kits.length,
        cpi: seriesMean('alt', String(year)),
      };
    });

const areasOf = visits =>
  Object.entries(visits.reduce((groups, v) => ((groups[v.omr] ||= []).push(v), groups), {}))
    .map(([name, members]) => {
      const prices = members.map(v => v.pris);
      return {
        name,
        visits: members,
        n: members.length,
        median: median(prices),
        interval: medianInterval(prices),
      };
    })
    .sort((a, b) => a.median - b.median || b.n - a.n);

const bandsOf = visits => {
  const scored = visits.filter(v => v.bmo != null);
  const bands = BANDS.map(([label, phrase, from, to]) => {
    const members = scored.filter(v => v.pris >= from && v.pris < to);
    const good = members.filter(v => v.bmo >= 5).length;
    return {
      label,
      phrase,
      to,
      n: members.length,
      good,
      wilson: wilsonInterval(good, members.length),
    };
  }).filter(band => band.n);
  const best = bands.reduce((a, b) => (b.good / b.n > a.good / a.n ? b : a));
  for (const band of bands)
    band.versusBest = band === best ? null : newcombeInterval(best.good, best.n, band.good, band.n);
  return { bands, best, scored };
};

export const pointModels = visits => {
  const periods = periodsOf(visits);
  const quick = { replicates: 0 };
  return {
    index: timeDummyIndex(visits, quick),
    real: timeDummyIndex(visits, { ...quick, deflator: priser.alt.data }),
    upTo: timeDummyIndex(
      visits.filter(v => v.pris <= SENSITIVITY_LIMIT),
      { ...quick, periods },
    ),
    trend: trendGrowth(visits, quick),
    trendBy: Object.fromEntries(
      SERIES.map(key => [key, trendGrowth(visits, { ...quick, deflator: priser[key].data })]),
    ),
  };
};

export const describe = (visits, places, isDanish) => {
  const prices = visits.map(v => v.pris);
  const years = yearsOf(visits, priser.alt.data);
  const periods = periodsOf(visits);
  const danish = places.filter(isDanish);
  const counted = prices.filter(p => p === median(prices)).length;
  return {
    visits,
    prices,
    n: prices.length,
    typical: median(prices),
    interval: medianInterval(prices),
    q1: quantile(prices, 0.25),
    q3: quantile(prices, 0.75),
    cheapest: visits.reduce((a, b) => (b.pris < a.pris ? b : a)),
    dearest: visits.reduce((a, b) => (b.pris > a.pris ? b : a)),
    tiesAtTypical: counted,
    missing: danish.reduce((s, p) => s + p.besog.filter(v => v.pris == null).length, 0),
    repeated: danish.filter(p => p.besog.filter(v => v.pris != null).length > 1).length,
    years,
    periods,
    base: periods[0],
    latest: periods.findLast(p => p.n >= ENOUGH_VISITS),
    areas: areasOf(visits),
    ...bandsOf(visits),
    rank: spearman(
      visits.filter(v => v.bmo != null).map(v => v.pris),
      visits.filter(v => v.bmo != null).map(v => v.bmo),
    ),
  };
};
