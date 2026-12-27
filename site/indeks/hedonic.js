import { ols, olsCoefficients } from './least-squares.js';
import {
  BOOTSTRAP_REPLICATES,
  BOOTSTRAP_SEED,
  Z95,
  bootstrapPValue,
  bootstrapSteps,
  decimalYear,
  deflate,
  drain,
  percentileInterval,
  yearOf,
} from './stats.js';

const SMALL_PERIOD = 10;

export const periodsOf = (visits, minimum = SMALL_PERIOD) => {
  const counts = new Map();
  for (const v of visits) counts.set(yearOf(v.dato), (counts.get(yearOf(v.dato)) ?? 0) + 1);
  const periods = [];
  let pooling = false;
  for (const year of [...counts.keys()].sort((a, b) => a - b)) {
    const n = counts.get(year);
    const small = n < minimum;
    const last = periods[periods.length - 1];
    if (small && pooling) {
      last.years.push(year);
      last.n += n;
    } else periods.push({ years: [year], n });
    pooling = small;
  }
  return periods;
};

const usableVisits = (visits, periods, withScore) =>
  visits.filter(
    v =>
      Number.isFinite(v.pris) &&
      v.pris > 0 &&
      (!withScore || Number.isFinite(v.bmo)) &&
      (!periods || periods.some(period => period.years.includes(yearOf(v.dato)))),
  );

const columnValue = (column, visit, meanScore, origin) => {
  if (column.kind === 'constant') return 1;
  if (column.kind === 'trend') return decimalYear(visit.dato) - origin;
  if (column.kind === 'period') return Number(column.years.includes(yearOf(visit.dato)));
  if (column.kind === 'area') return Number(visit.omr === column.area);
  return visit.bmo - meanScore;
};

export const hedonicDesign = (
  visits,
  {
    periods = periodsOf(visits),
    trend = false,
    withArea = true,
    withScore = true,
    baseArea = 'Nørrebro',
    deflator = null,
  } = {},
) => {
  const rows = usableVisits(visits, trend ? null : periods, withScore);
  const areas = [...new Set(rows.map(v => v.omr))].sort();
  const base = areas.includes(baseArea) ? baseArea : areas[0];
  const meanScore = withScore ? rows.reduce((s, v) => s + v.bmo, 0) / rows.length : 0;
  const origin = rows.reduce((first, v) => Math.min(first, yearOf(v.dato)), Infinity);
  const columns = [{ kind: 'constant' }];
  if (trend) columns.push({ kind: 'trend' });
  else periods.slice(1).forEach(period => columns.push({ kind: 'period', years: period.years }));
  if (withArea) areas.filter(a => a !== base).forEach(area => columns.push({ kind: 'area', area }));
  if (withScore) columns.push({ kind: 'score' });
  return {
    rows,
    columns,
    baseArea: withArea ? base : null,
    X: rows.map(v => columns.map(column => columnValue(column, v, meanScore, origin))),
    y: rows.map(v => Math.log(deflator ? deflate(v.pris, v.dato, deflator) : v.pris)),
  };
};

const exponentiated = interval =>
  interval && { lower: Math.exp(interval.lower), upper: Math.exp(interval.upper) };

function* fitModelSteps(design, { replicates = BOOTSTRAP_REPLICATES, seed = BOOTSTRAP_SEED } = {}) {
  const fit = ols(design.X, design.y);
  if (!fit) return null;
  const draws =
    replicates > 0
      ? yield* bootstrapSteps(
          design.y.length,
          indices =>
            olsCoefficients(
              Array.from(indices, i => design.X[i]),
              Array.from(indices, i => design.y[i]),
            ),
          { replicates, seed },
        )
      : null;
  const effect = j => {
    const column = draws ? draws.samples.map(s => s[j]) : null;
    return {
      ratio: Math.exp(fit.coef[j]),
      hc3:
        fit.se[j] != null
          ? exponentiated({
              lower: fit.coef[j] - Z95 * fit.se[j],
              upper: fit.coef[j] + Z95 * fit.se[j],
            })
          : null,
      bootstrap: column ? exponentiated(percentileInterval(column)) : null,
      p: column ? bootstrapPValue(column) : null,
    };
  };
  return { fit, draws, effect };
}

const modelSummary = (design, model) => {
  const countIn = area => design.rows.filter(v => v.omr === area).length;
  const scoreColumn = design.columns.findIndex(c => c.kind === 'score');
  return {
    n: design.rows.length,
    areas: design.baseArea
      ? [
          {
            area: design.baseArea,
            n: countIn(design.baseArea),
            ratio: 1,
            hc3: null,
            bootstrap: null,
            p: null,
          },
          ...design.columns.flatMap((c, j) =>
            c.kind === 'area' ? [{ area: c.area, n: countIn(c.area), ...model.effect(j) }] : [],
          ),
        ]
      : [],
    score: scoreColumn > 0 ? model.effect(scoreColumn) : null,
    rSquared: model.fit.rSquared,
    sigma: model.fit.sigma,
    rejected: model.draws ? model.draws.rejected : null,
  };
};

export function* timeDummyIndexSteps(visits, options = {}) {
  const periods = options.periods ?? periodsOf(visits);
  const design = hedonicDesign(visits, { ...options, periods, trend: false });
  const model = yield* fitModelSteps(design, options);
  if (!model) return null;
  // One lone early visit moves every figure, and resampling around it looks surer than it is.
  const thinBase = periods[0].n < SMALL_PERIOD;
  const effectOf = column => {
    const effect = model.effect(column);
    return thinBase ? { ...effect, hc3: null, bootstrap: null, p: null } : effect;
  };
  return {
    periods: periods.map((period, t) => ({
      years: period.years,
      n: design.rows.filter(v => period.years.includes(yearOf(v.dato))).length,
      ...(t === 0
        ? { ratio: 1, hc3: null, bootstrap: null, p: null }
        : effectOf(design.columns.findIndex(c => c.years === period.years))),
    })),
    ...modelSummary(design, model),
  };
}

export const timeDummyIndex = (visits, options) => drain(timeDummyIndexSteps(visits, options));

export function* trendGrowthSteps(visits, options = {}) {
  const design = hedonicDesign(visits, { ...options, trend: true });
  const model = yield* fitModelSteps(design, options);
  return model && { perYear: model.effect(1), ...modelSummary(design, model) };
}

export const trendGrowth = (visits, options) => drain(trendGrowthSteps(visits, options));
