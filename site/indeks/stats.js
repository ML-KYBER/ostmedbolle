export { ols, olsCoefficients } from './least-squares.js';

export const Z95 = 1.959963984540054;
export const BOOTSTRAP_REPLICATES = 1999;
export const BOOTSTRAP_SEED = 20221;

const ascending = values => Float64Array.from(values).sort();

export const quantile = (values, p) => {
  const s = ascending(values),
    n = s.length;
  if (!n) return null;
  const h = p * (n + 1),
    lo = Math.floor(h);
  if (lo < 1) return s[0];
  if (lo >= n) return s[n - 1];
  return s[lo - 1] + (h - lo) * (s[lo] - s[lo - 1]);
};

export const median = values => quantile(values, 0.5);

const binomialCdf = (n, p) => {
  const cdf = new Float64Array(n + 1),
    oddsLog = Math.log(p) - Math.log1p(-p);
  let logPmf = n * Math.log1p(-p),
    total = 0;
  for (let k = 0; k <= n; k++) {
    if (k > 0) logPmf += Math.log((n - k + 1) / k) + oddsLog;
    total += Math.exp(logPmf);
    cdf[k] = total;
  }
  return cdf;
};

export const quantileInterval = (values, p, level = 0.95) => {
  const s = ascending(values),
    n = s.length,
    tail = (1 - level) / 2;
  if (!n) return null;
  const cdf = binomialCdf(n, p);
  let lowerRank = 0,
    upperRank = n + 1;
  while (lowerRank < n && cdf[lowerRank] <= tail) lowerRank++;
  while (upperRank > 1 && 1 - cdf[upperRank - 2] <= tail) upperRank--;
  if (lowerRank < 1 || upperRank > n || lowerRank >= upperRank) return null;
  return {
    lower: s[lowerRank - 1],
    upper: s[upperRank - 1],
    ranks: [lowerRank, upperRank],
    coverage: cdf[upperRank - 1] - cdf[lowerRank - 1],
  };
};

export const medianInterval = (values, level = 0.95) => quantileInterval(values, 0.5, level);

export const midRankPercentile = (values, value) => {
  let below = 0,
    equal = 0;
  for (const x of values) {
    if (x < value) below++;
    else if (x === value) equal++;
  }
  return values.length ? (below + equal / 2) / values.length : null;
};

export const mulberry32 = seed => {
  let state = seed | 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

export function* bootstrapSteps(
  n,
  statistic,
  { replicates = BOOTSTRAP_REPLICATES, seed = BOOTSTRAP_SEED } = {},
) {
  const random = mulberry32(seed),
    samples = [],
    indices = new Int32Array(n);
  let rejected = 0;
  while (samples.length < replicates) {
    for (let i = 0; i < n; i++) indices[i] = Math.floor(random() * n);
    const value = statistic(indices);
    if (value) samples.push(value);
    else if (++rejected > replicates) return null;
    yield samples.length;
  }
  return { samples, rejected };
}

export const drain = steps => {
  let step = steps.next();
  while (!step.done) step = steps.next();
  return step.value;
};

export const bootstrap = (n, statistic, options) => drain(bootstrapSteps(n, statistic, options));

export const bootstrapPValue = (samples, value = 0) => {
  let below = 0,
    above = 0;
  for (const sample of samples) {
    if (sample <= value) below++;
    if (sample >= value) above++;
  }
  return Math.min(1, (2 * (1 + Math.min(below, above))) / (samples.length + 1));
};

export const holm = pValues => {
  const m = pValues.length,
    order = pValues.map((_, i) => i).sort((a, b) => pValues[a] - pValues[b] || a - b),
    adjusted = new Array(m);
  let running = 0;
  order.forEach((i, rank) => {
    running = Math.max(running, Math.min(1, (m - rank) * pValues[i]));
    adjusted[i] = running;
  });
  return adjusted;
};

export const percentileInterval = (samples, level = 0.95) => {
  const s = ascending(samples),
    b = s.length,
    k = Math.max(1, Math.floor(((b + 1) * (1 - level)) / 2 + 1e-9));
  return { lower: s[k - 1], upper: s[b - k] };
};

export const yearOf = dato => Number(dato.slice(0, 4));

export const decimalYear = dato => {
  const [y, m, d] = dato.split('-').map(Number),
    start = Date.UTC(y, 0, 1);
  return y + (Date.UTC(y, m - 1, d) - start) / (Date.UTC(y + 1, 0, 1) - start);
};

export const seriesValueAt = (series, month) => {
  const key = month.slice(0, 7);
  if (series[key] != null) return series[key];
  const months = Object.keys(series).sort(),
    earlier = months.filter(m => m <= key);
  return series[earlier.length ? earlier[earlier.length - 1] : months[0]];
};

export const deflate = (price, month, series) => (price * 100) / seriesValueAt(series, month);

export const toPriceLevel = (price, fromMonth, toMonth, series) =>
  (price * seriesValueAt(series, toMonth)) / seriesValueAt(series, fromMonth);

export const wilsonInterval = (successes, n, z = Z95) => {
  if (!n) return null;
  const share = successes / n,
    z2 = z * z,
    denominator = 1 + z2 / n,
    centre = (share + z2 / (2 * n)) / denominator,
    half = (z * Math.sqrt((share * (1 - share)) / n + z2 / (4 * n * n))) / denominator;
  return { share, lower: Math.max(0, centre - half), upper: Math.min(1, centre + half) };
};

export const averageRanks = values => {
  const order = values.map((_, i) => i).sort((a, b) => values[a] - values[b] || a - b),
    ranks = new Array(values.length);
  for (let i = 0; i < order.length;) {
    let j = i;
    while (j + 1 < order.length && values[order[j + 1]] === values[order[i]]) j++;
    for (let t = i; t <= j; t++) ranks[order[t]] = (i + j) / 2 + 1;
    i = j + 1;
  }
  return ranks;
};

const pearson = (x, y) => {
  const n = x.length,
    mx = x.reduce((s, v) => s + v, 0) / n,
    my = y.reduce((s, v) => s + v, 0) / n;
  let sxy = 0,
    sxx = 0,
    syy = 0;
  for (let i = 0; i < n; i++) {
    sxy += (x[i] - mx) * (y[i] - my);
    sxx += (x[i] - mx) ** 2;
    syy += (y[i] - my) ** 2;
  }
  return sxx > 0 && syy > 0 ? sxy / Math.sqrt(sxx * syy) : null;
};

export const spearman = (x, y, z = Z95) => {
  const n = x.length,
    rho = n > 1 ? pearson(averageRanks(x), averageRanks(y)) : null;
  if (rho == null || n < 4) return { n, rho, lower: null, upper: null };
  const centre = Math.atanh(rho),
    half = z * Math.sqrt(1.06 / (n - 3));
  return { n, rho, lower: Math.tanh(centre - half), upper: Math.tanh(centre + half) };
};

export const newcombeInterval = (k1, n1, k2, n2, z = Z95) => {
  const a = wilsonInterval(k1, n1, z),
    b = wilsonInterval(k2, n2, z);
  if (!a || !b) return null;
  const difference = a.share - b.share;
  return {
    difference,
    lower: difference - Math.hypot(a.share - a.lower, b.upper - b.share),
    upper: difference + Math.hypot(a.upper - a.share, b.share - b.lower),
  };
};
