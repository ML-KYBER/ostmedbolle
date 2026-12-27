import { readFileSync } from 'node:fs';
import { seededRandom } from '../../site/assets/js/core/random.js';
import {
  hedonicDesign,
  periodsOf,
  timeDummyIndex,
  timeDummyIndexSteps,
  trendGrowth,
} from '../../site/indeks/hedonic.js';
import {
  Z95,
  averageRanks,
  bootstrap,
  bootstrapPValue,
  bootstrapSteps,
  decimalYear,
  deflate,
  holm,
  median,
  medianInterval,
  midRankPercentile,
  newcombeInterval,
  ols,
  olsCoefficients,
  percentileInterval,
  quantile,
  quantileInterval,
  seriesValueAt,
  spearman,
  toPriceLevel,
  wilsonInterval,
  yearOf,
} from '../../site/indeks/stats.js';
import { steder } from '../../site/kort/steder.js';
import { createSuite } from '../support/suite.mjs';

const TOLERANCE = 1e-9;
const fixture = JSON.parse(
  readFileSync(new URL('../fixtures/price-index-reference.json', import.meta.url), 'utf8'),
);

const { check, finish } = createSuite();

const near = (a, b, tolerance = TOLERANCE) =>
  a === b || (Number.isFinite(a) && Math.abs(a - b) <= tolerance * Math.max(1, Math.abs(b)));

const close = (name, actual, expected, tolerance = TOLERANCE) =>
  check(name, near(actual, expected, tolerance), `${actual} vs ${expected}`);

const closeInterval = (name, actual, expected, tolerance = TOLERANCE) => {
  if (expected == null) return check(name, actual == null, JSON.stringify(actual));
  close(`${name} lower`, actual?.lower, expected.lower, tolerance);
  close(`${name} upper`, actual?.upper, expected.upper, tolerance);
};

const same = (name, actual, expected) =>
  check(name, JSON.stringify(actual) === JSON.stringify(expected), JSON.stringify(actual));

const oneToTen = Array.from({ length: 10 }, (_, i) => i + 1);
close('quantile def 6 at 0.25 of 1..10', quantile(oneToTen, 0.25), 2.75);
close('quantile def 6 at 0.75 of 1..10', quantile(oneToTen, 0.75), 8.25);
close('quantile def 6 clamps low', quantile(oneToTen, 0.05), 1);
close('quantile def 6 clamps high', quantile(oneToTen, 0.99), 10);
close('median of odd n', median([3, 1, 2]), 2);
close('median of even n', median([4, 1, 3, 2]), 2.5);
check('quantile of nothing is null', quantile([], 0.5) === null);

same('median interval n = 6 uses the extremes', medianInterval([6, 1, 5, 2, 4, 3]).ranks, [1, 6]);
close('median interval n = 6 coverage', medianInterval([1, 2, 3, 4, 5, 6]).coverage, 62 / 64);
check('median interval n = 5 is impossible at 95 %', medianInterval([1, 2, 3, 4, 5]) === null);
same('median interval n = 10', medianInterval(oneToTen).ranks, [2, 9]);
close('median interval n = 10 coverage', medianInterval(oneToTen).coverage, 1 - 22 / 1024);
check(
  'median interval n = 10 at 99 % widens',
  medianInterval(oneToTen, 0.99).lower === 1 && medianInterval(oneToTen, 0.99).upper === 10,
);

close('mid-rank splits ties', midRankPercentile([1, 2, 2, 3], 2), 0.5);
close('mid-rank below all', midRankPercentile([1, 2, 3], 0), 0);
close('mid-rank above all', midRankPercentile([1, 2, 3], 9), 1);

const first = seededRandom(20221);
const second = seededRandom(20221);
const stream = Array.from({ length: 1000 }, first);
check(
  'the generator repeats with the same seed',
  stream.every(x => x === second()),
);
check(
  'the generator stays in [0, 1)',
  stream.every(x => x >= 0 && x < 1),
);
close('its mean is near 0.5', stream.reduce((s, x) => s + x, 0) / 1000, 0.5, 0.05);

const shuffled = Array.from({ length: 1999 }, (_, i) => ((i * 7919) % 1999) + 1);
same('percentile interval for B = 1999 takes ranks 50 and 1950', percentileInterval(shuffled), {
  lower: 50,
  upper: 1950,
});
let calls = 0;
const redrawn = bootstrap(5, indices => (++calls % 4 ? [indices[0]] : null), { replicates: 30 });
check('bootstrap redraws a rejected replicate', redrawn.samples.length === 30, redrawn.rejected);
check('bootstrap counts the rejected draws', redrawn.rejected === 9, redrawn.rejected);
same(
  'bootstrap is deterministic',
  bootstrap(7, idx => [idx[0], idx[6]], { replicates: 50 }),
  bootstrap(7, idx => [idx[0], idx[6]], { replicates: 50 }),
);
check('bootstrap gives up on a statistic that never fits', bootstrap(3, () => null) === null);

const line = ols(
  [0, 1, 2, 3].map(x => [1, x]),
  [1, 3, 5, 7],
);
close('ols recovers an exact line: intercept', line.coef[0], 1);
close('ols recovers an exact line: slope', line.coef[1], 2);
close('ols exact line has R squared 1', line.rSquared, 1);
const cubic = oneToTen.map(x => [1, x, x * x, x * x * x]);
const cubicFit = olsCoefficients(
  cubic,
  oneToTen.map(x => 2 - 3 * x + 0.5 * x * x - 0.01 * x * x * x),
);
[2, -3, 0.5, -0.01].forEach((c, j) =>
  close(`ols recovers a cubic coefficient ${j}`, cubicFit[j], c),
);
const values = [1, 2, 3, 4, 6];
const meanOnly = ols(
  values.map(() => [1]),
  values,
);
const meanHc3 = Math.sqrt(values.reduce((s, v) => s + (v - 3.2) ** 2 / (1 - 1 / 5) ** 2, 0) / 25);
close('ols mean-only model gives the mean', meanOnly.coef[0], 3.2);
close('HC3 for the mean equals its closed form', meanOnly.se[0], meanHc3);
close('leverage of the mean-only model is 1/n', meanOnly.leverage[2], 0.2);
const groupA = [3, 5, 4];
const groupB = [8, 6, 9, 11];

const hc3Part = g => {
  const m = g.reduce((s, v) => s + v, 0) / g.length;
  return g.reduce((s, v) => s + (v - m) ** 2, 0) / (g.length - 1) ** 2;
};

const twoGroups = ols(
  [...groupA.map(() => [1, 0]), ...groupB.map(() => [1, 1])],
  [...groupA, ...groupB],
);
close('dummy coefficient is the difference of means', twoGroups.coef[1], 8.5 - 4);
close(
  'HC3 of a two-group dummy equals the sum of group variances over n - 1',
  twoGroups.se[1],
  Math.sqrt(hc3Part(groupA) + hc3Part(groupB)),
);
check(
  'ols returns null for collinear columns',
  ols(
    [
      [1, 2],
      [1, 2],
      [1, 2],
    ],
    [1, 2, 3],
  ) === null,
);
check('ols returns null for fewer rows than columns', ols([[1, 2]], [1]) === null);
const loneRow = ols(
  [
    [1, 0],
    [1, 0],
    [1, 1],
  ],
  [1, 2, 3],
);
check('HC3 is undefined for what hangs on one row', loneRow.se[1] === null, String(loneRow.se));
close('HC3 of the rest stands beside a row with leverage 1', loneRow.se[0], Math.sqrt(0.5));

same(
  'periods pool a run of small years',
  periodsOf(
    [2020, 2021, 2022, 2023, 2024].flatMap((y, i) =>
      Array.from({ length: [12, 3, 4, 15, 2][i] }, () => ({ dato: `${y}-05-01` })),
    ),
  ).map(p => p.years),
  [[2020], [2021, 2022], [2023], [2024]],
);

close('decimal year of 1 January', decimalYear('2024-01-01'), 2024);
close('decimal year mid leap year', decimalYear('2024-07-02'), 2024.5);
close('decimal year of 31 December', decimalYear('2023-12-31'), 2023 + 364 / 365);

const series = { '2022-01': 80, '2022-03': 100 };
close('series value carries forward', seriesValueAt(series, '2022-02-15'), 80);
close('series value before the first month', seriesValueAt(series, '2021-12'), 80);
close('series value after the last month', seriesValueAt(series, '2023-05-01'), 100);
close('deflate to the base 100', deflate(50, '2022-03-10', series), 50);
close('price moved to a later level', toPriceLevel(40, '2022-01-20', '2022-03', series), 50);

const visit = (dato, pris, omr = 'Nørrebro', bmo = 4) => ({ dato, pris, omr, bmo });
const twoYears = [
  visit('2022-03-01', 30),
  visit('2022-06-01', 40),
  visit('2022-09-01', 35),
  visit('2023-02-01', 33),
  visit('2023-08-01', 48),
];
const geometricMean = xs => Math.exp(xs.reduce((s, x) => s + Math.log(x), 0) / xs.length);
const plainIndex = timeDummyIndex(twoYears, {
  periods: [{ years: [2022] }, { years: [2023] }],
  withArea: false,
  withScore: false,
  replicates: 0,
});
close(
  'time dummy index without characteristics is the ratio of geometric means',
  plainIndex.periods[1].ratio,
  geometricMean([33, 48]) / geometricMean([30, 40, 35]),
);

const built = [];
[2022, 2023, 2024].forEach((year, t) =>
  ['Nørrebro', 'Østerbro'].forEach((omr, a) =>
    [3, 4.5, 5.5].forEach(bmo =>
      built.push(
        visit(
          `${year}-04-0${1 + a}`,
          30 * [1, 1.1, 1.2][t] * [1, 0.9][a] * Math.exp(0.05 * bmo),
          omr,
          bmo,
        ),
      ),
    ),
  ),
);
const exact = timeDummyIndex(built, {
  periods: [{ years: [2022] }, { years: [2023] }, { years: [2024] }],
  replicates: 199,
});
close('exact model: 2023 index', exact.periods[1].ratio, 1.1);
close('exact model: 2024 index', exact.periods[2].ratio, 1.2);
close('exact model: area effect', exact.areas[1].ratio, 0.9);
close('exact model: score per point', exact.score.ratio, Math.exp(0.05));
close('exact model: bootstrap collapses on the truth', exact.periods[2].bootstrap.upper, 1.2);
close('exact model: HC3 collapses on the truth', exact.periods[2].hc3.lower, 1.2);

const trendVisits = ['2022-02-01', '2023-05-17', '2024-11-30', '2025-07-04', '2026-01-09'].map(
  dato => visit(dato, 30 * 1.05 ** (decimalYear(dato) - 2022)),
);
close(
  'trend recovers 5 % a year',
  trendGrowth(trendVisits, { withArea: false, withScore: false, replicates: 0 }).perYear.ratio,
  1.05,
);

close('Wilson 0 of 10: upper', wilsonInterval(0, 10).upper, (Z95 * Z95) / (10 + Z95 * Z95));
close('Wilson 10 of 10: lower', wilsonInterval(10, 10).lower, 10 / (10 + Z95 * Z95));
close('Wilson is symmetric', wilsonInterval(3, 17).lower, 1 - wilsonInterval(14, 17).upper);
check('Wilson of no trials is null', wilsonInterval(0, 0) === null);

close('bootstrap p when every draw is above 0', bootstrapPValue([1, 2, 3]), 0.5);
close(
  'bootstrap p counts the smaller side',
  bootstrapPValue([-1, 2, 3, 4, 5, 6, 7, 8, 9]),
  (2 * 2) / 10,
);
close('bootstrap p is at most 1', bootstrapPValue([-1, 1]), 1);
same('Holm steps down and stays monotone', holm([0.01, 0.04, 0.03]), [0.03, 0.06, 0.06]);
same('Holm caps at 1', holm([0.5, 0.6]), [1, 1]);
const twoShares = newcombeInterval(14, 22, 13, 37);
const w1 = wilsonInterval(14, 22);
const w2 = wilsonInterval(13, 37);
close('Newcombe difference', twoShares.difference, 14 / 22 - 13 / 37);
close(
  'Newcombe lower from the Wilson limits',
  twoShares.lower,
  twoShares.difference - Math.sqrt((w1.share - w1.lower) ** 2 + (w2.upper - w2.share) ** 2),
);
close('Newcombe is antisymmetric', newcombeInterval(13, 37, 14, 22).upper, -twoShares.lower);
check('Newcombe of no trials is null', newcombeInterval(1, 0, 2, 3) === null);
let stepCount = 0;
const steps = bootstrapSteps(4, idx => [idx[0]], { replicates: 25 });
for (let s = steps.next(); !s.done; s = steps.next()) stepCount++;
check('bootstrap steps yield once per replicate', stepCount === 25, stepCount);

same('average ranks split ties', averageRanks([10, 20, 20, 30]), [1, 2.5, 2.5, 4]);
close('Spearman without ties', spearman([1, 2, 3, 4, 5], [2, 1, 4, 3, 5]).rho, 0.8);
close('Spearman with ties', spearman([1, 2, 2, 3], [1, 2, 3, 4]).rho, 4.5 / Math.sqrt(22.5));
close(
  'Spearman Fisher z interval',
  spearman([1, 2, 3, 4, 5], [2, 1, 4, 3, 5]).upper,
  Math.tanh(Math.atanh(0.8) + Z95 * Math.sqrt(1.06 / 2)),
);
check('Spearman of three pairs has no interval', spearman([1, 2, 3], [1, 3, 2]).lower === null);

const known = new Map(
  steder.flatMap(place => place.besog.map(v => [`${place.slug} ${v.dato} ${v.pris}`, v])),
);
check(
  'fixture visits come from steder.js',
  fixture.visits.every(v => known.get(`${v.slug} ${v.dato} ${v.pris}`)?.bmo === v.bmo),
);
const visits = fixture.visits;
const prices = visits.map(v => v.pris);
for (const [p, value] of Object.entries(fixture.quantiles))
  close(`fixture quantile ${p}`, quantile(prices, Number(p)), value);
for (const [p, value] of Object.entries(fixture.quantileIntervals)) {
  const interval = quantileInterval(prices, Number(p));
  same(
    `fixture quantile interval ${p}`,
    [interval.lower, interval.upper, interval.ranks],
    [value.lower, value.upper, value.ranks],
  );
  close(`fixture quantile interval ${p} coverage`, interval.coverage, value.coverage);
}
for (const [group, value] of Object.entries(fixture.medianIntervals)) {
  const members =
    group === 'all'
      ? prices
      : visits.filter(v => String(yearOf(v.dato)) === group || v.omr === group).map(v => v.pris);
  const interval = medianInterval(members);
  if (value === null) check(`fixture median interval ${group} is impossible`, interval === null);
  else {
    same(
      `fixture median interval ${group}`,
      [interval.lower, interval.upper],
      [value.lower, value.upper],
    );
    close(`fixture median interval ${group} coverage`, interval.coverage, value.coverage);
  }
}
for (const [price, value] of Object.entries(fixture.midRank))
  close(`fixture mid-rank at ${price}`, midRankPercentile(prices, Number(price)), value);
same(
  'fixture first draws of the generator',
  Array.from({ length: 5 }, seededRandom(20221)),
  fixture.mulberry32,
);
same('fixture periods', periodsOf(visits), fixture.periods);

const compareModel = (label, result, expected) => {
  check(`${label} n`, result.n === expected.n, result.n);
  check(`${label} rejected draws`, result.rejected === expected.rejected, result.rejected);
  close(`${label} R squared`, result.rSquared, expected.rSquared);
  close(`${label} sigma`, result.sigma, expected.sigma);
  const effects = [
    ...(result.periods ?? []).slice(1).map(p => [`period:${p.years.join('-')}`, p]),
    ...result.areas.slice(1).map(a => [`area:${a.area}`, a]),
    ...(result.score ? [['score', result.score]] : []),
    ...(result.perYear ? [['trend', result.perYear]] : []),
  ];
  check(
    `${label} has every effect`,
    effects.length === Object.keys(expected.effects).length,
    effects.map(e => e[0]),
  );
  for (const [name, effect] of effects) {
    const target = expected.effects[name];
    close(`${label} ${name} ratio`, effect.ratio, target?.ratio);
    closeInterval(`${label} ${name} HC3`, effect.hc3, target?.hc3);
    closeInterval(`${label} ${name} bootstrap`, effect.bootstrap, target?.bootstrap);
    close(`${label} ${name} bootstrap p`, effect.p, target?.p);
    if (expected.counts[name] != null)
      check(`${label} ${name} n`, effect.n === expected.counts[name], effect.n);
  }
};

const cpi = fixture.series.alt;
const bread = fixture.series.brod;
const indexRuns = {
  nominal: timeDummyIndex(visits),
  areaOnly: timeDummyIndex(visits, { withScore: false }),
  plain: timeDummyIndex(visits, { withArea: false, withScore: false }),
  real: timeDummyIndex(visits, { deflator: cpi }),
  bread: timeDummyIndex(visits, { deflator: bread }),
  upTo55: timeDummyIndex(
    visits.filter(v => v.pris <= 55),
    { periods: periodsOf(visits) },
  ),
};
const trendRuns = {
  nominal: trendGrowth(visits),
  real: trendGrowth(visits, { deflator: cpi }),
  bread: trendGrowth(visits, { deflator: bread }),
};
for (const [name, result] of Object.entries(indexRuns))
  compareModel(`index ${name}`, result, fixture.index[name]);
for (const [name, result] of Object.entries(trendRuns))
  compareModel(`trend ${name}`, result, fixture.trend[name]);
for (const [key, expected] of Object.entries(fixture.trendBy))
  compareModel(
    `trend deflated by ${key}`,
    trendGrowth(visits, { deflator: fixture.series[key] }),
    expected,
  );
const nominalAreas = indexRuns.nominal.areas.slice(1);
const adjusted = holm(nominalAreas.map(a => a.p));
nominalAreas.forEach((a, i) =>
  close(`fixture Holm ${a.area}`, adjusted[i], fixture.holm[`area:${a.area}`]),
);
const stepwise = timeDummyIndexSteps(visits);
let yields = 0;
let step = stepwise.next();
while (!step.done) {
  yields++;
  step = stepwise.next();
}
check('the stepwise index yields once per draw', yields === 1999 + 38, yields);
same('the stepwise index equals the plain one', step.value, indexRuns.nominal);

const quality = timeDummyIndex(visits, { replicates: 0 });
const design = hedonicDesign(visits, { periods: periodsOf(visits) });
const meanOf = xs => xs.reduce((s, x) => s + x, 0) / xs.length;
quality.periods.slice(1).forEach(period => {
  const inPeriod = years => design.rows.filter(v => years.includes(yearOf(v.dato)));
  const now = inPeriod(period.years);
  const base = inPeriod(quality.periods[0].years);
  const shift =
    Math.log(quality.score.ratio) * (meanOf(now.map(v => v.bmo)) - meanOf(base.map(v => v.bmo))) +
    quality.areas
      .slice(1)
      .reduce(
        (s, a) =>
          s +
          Math.log(a.ratio) *
            (now.filter(v => v.omr === a.area).length / now.length -
              base.filter(v => v.omr === a.area).length / base.length),
        0,
      );
  close(
    `index ${period.years.join('-')} is the geometric mean ratio times the quality factor`,
    period.ratio,
    (geometricMean(now.map(v => v.pris)) / geometricMean(base.map(v => v.pris))) * Math.exp(-shift),
  );
});

fixture.wilson.forEach(band => {
  const interval = wilsonInterval(band.k, band.n);
  close(`fixture Wilson ${band.band} lower`, interval.lower, band.lower);
  close(`fixture Wilson ${band.band} upper`, interval.upper, band.upper);
});
fixture.newcombe.forEach(pair => {
  const a = fixture.wilson.find(b => b.band === pair.a);
  const b = fixture.wilson.find(c => c.band === pair.b);
  const interval = newcombeInterval(a.k, a.n, b.k, b.n);
  close(`fixture Newcombe ${pair.a} vs ${pair.b} lower`, interval.lower, pair.lower);
  close(`fixture Newcombe ${pair.a} vs ${pair.b} upper`, interval.upper, pair.upper);
});
const scored = visits.filter(v => v.bmo != null);
const rank = spearman(
  scored.map(v => v.pris),
  scored.map(v => v.bmo),
);
close('fixture Spearman rho', rank.rho, fixture.spearman.rho);
closeInterval('fixture Spearman interval', rank, fixture.spearman);
visits.forEach((v, i) => {
  close(`fixture real price ${i}`, deflate(v.pris, v.dato, cpi), fixture.real[i]);
  close(
    `fixture price at today's level ${i}`,
    toPriceLevel(v.pris, v.dato, fixture.todayLevel.month, bread),
    fixture.todayLevel.prices[i],
  );
});

finish();
