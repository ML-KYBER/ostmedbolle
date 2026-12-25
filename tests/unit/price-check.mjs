import { register } from 'node:module';

const hooks = `data:text/javascript,${encodeURIComponent(`
const stub = 'data:text/javascript,' + encodeURIComponent('export const DISTRICTS=[];export const COPENHAGEN_CENTRE={lat:0,lon:0};export const distanceInMeters=()=>0;');
export const resolve = (specifier, context, next) =>
  specifier.endsWith('/kort/js/places/places.js') ? { url: stub, shortCircuit: true } : next(specifier, context);
`)}`;
register(hooks);

const { priceVerdict } = await import('../../site/indeks/visits.js');
const { priser, senesteMaaned } = await import('../../site/indeks/data.js');
const { steder } = await import('../../site/kort/steder.js');
const { wilsonInterval } = await import('../../site/indeks/stats.js');

let ok = 0,
  fail = 0;
const check = (name, passed, info = '') => {
  if (passed) ok++;
  else {
    fail++;
    console.log('FAIL', name, info);
  }
};
const close = (name, actual, expected, tolerance = 1e-9) =>
  check(name, Math.abs(actual - expected) <= tolerance, `${actual} vs ${expected}`);

const flat = { '2022-01': 100, '2022-02': 100, '2022-03': 100 };
const rising = { '2022-01': 100, '2022-03': 110, '2022-04': 120 };
const at = (prices, date = '2022-02-10') => prices.map(pris => ({ dato: date, pris }));

{
  const v = priceVerdict(30, at([20, 25, 30, 35, 40]), { series: flat, month: '2022-02' });
  check(
    'tie: below counts',
    v.below === 2 && v.equal === 1 && v.above === 2,
    JSON.stringify([v.below, v.equal, v.above]),
  );
  close('tie: mid-rank percentile', v.percentile, 0.5);
  close('tie: cheaper share splits the tie', v.cheaperShare, 0.5);
  close('tie: dearer share splits the tie', v.dearerShare, 0.5);
  check(
    'tie: whole percents sum to 100',
    v.cheaperPct + v.dearerPct === 100 && v.cheaperPct === 50,
  );
  check('tie: position is middle', v.position === 'midt');
  check(
    'tie: median price is almost ordinary',
    v.verdict === 'almindeligt' && v.verdictText === 'Helt almindeligt.',
  );
}
{
  const v = priceVerdict(35, at([35, 35, 35, 35, 40, 30, 35, 35, 35, 35]), {
    series: flat,
    month: '2022-02',
  });
  check('heap: 8 ties', v.equal === 8 && v.below === 1 && v.above === 1);
  close('heap: share cheaper is (1 + 4) / 10', v.cheaperShare, 0.5);
  close('heap: the two shares sum to one', v.cheaperShare + v.dearerShare, 1);
}
{
  const v = priceVerdict(10, at([20, 25, 30, 35]), { series: flat, month: '2022-02' });
  check('below all: counts', v.below === 0 && v.equal === 0 && v.above === 4);
  check(
    'below all: position and verdict',
    v.position === 'billigst' && v.verdict === 'godt' && v.verdictText === 'Et godt køb.',
  );
  close('below all: percentile 0', v.percentile, 0);
  check('below all: 0 and 100 percent', v.cheaperPct === 0 && v.dearerPct === 100);
  close('below all: Wilson lower is 0', v.cheaperInterval.lower, 0);
  check('below all: Wilson upper above 0', v.cheaperInterval.upper > 0.3);
}
{
  const v = priceVerdict(99, at([20, 25, 30, 35]), { series: flat, month: '2022-02' });
  check('above all: counts', v.below === 4 && v.equal === 0 && v.above === 0);
  check(
    'above all: position and verdict',
    v.position === 'dyrest' && v.verdict === 'dyr' && v.verdictText === 'Det var en dyr en.',
  );
  close('above all: percentile 1', v.percentile, 1);
  check('above all: 100 and 0 percent', v.cheaperPct === 100 && v.dearerPct === 0);
}
{
  const v = priceVerdict(30, at([20, 30, 30, 40]), { series: flat, month: '2022-02' });
  check(
    'only ties at the edge: not billigst',
    v.position === 'midt' && v.below === 1 && v.equal === 2,
  );
}
{
  const visits = [
    { dato: '2022-01-15', pris: 100 },
    { dato: '2022-03-20', pris: 100 },
  ];
  const v = priceVerdict(100, visits, { series: rising, month: '2022-04' });
  close('moved: January 100 kr. at April level (120/100)', v.prices[0], 120);
  close('moved: March 100 kr. at April level (120/110)', v.prices[1], (100 * 120) / 110);
  check(
    'moved: a price of 100 is now cheaper than both',
    v.below === 0 && v.above === 2 && v.position === 'billigst',
  );
  const same = priceVerdict(100, [{ dato: '2022-04-02', pris: 100 }], {
    series: rising,
    month: '2022-04',
  });
  check(
    'moved: same month returns the price exactly, a tie',
    same.prices[0] === 100 && same.equal === 1,
  );
}
{
  const v = priceVerdict(100, [{ dato: '2022-02-14', pris: 100 }], {
    series: rising,
    month: '2022-04',
  });
  close(
    'missing month: February uses the latest month at or before it (January, 100)',
    v.prices[0],
    120,
  );
  const early = priceVerdict(100, [{ dato: '2021-06-01', pris: 100 }], {
    series: rising,
    month: '2022-04',
  });
  close(
    'missing month: before the series uses the first month (January, 100)',
    early.prices[0],
    120,
  );
  const late = priceVerdict(100, [{ dato: '2022-09-01', pris: 100 }], {
    series: rising,
    month: '2022-04',
  });
  close('missing month: after the series uses the last month, so no change', late.prices[0], 100);
  const target = priceVerdict(100, [{ dato: '2022-03-01', pris: 100 }], {
    series: rising,
    month: '2022-02',
  });
  close(
    'missing target month: February uses January (100): March 100 kr. becomes 100 * 100/110',
    target.prices[0],
    100 / 1.1,
  );
}
{
  const v = priceVerdict(40, at([20, 30, 35, 40, 50, 60, 70, 80]), {
    series: flat,
    month: '2022-02',
  });
  close('quartile 1 is definition 6', v.q1, 31.25);
  close('quartile 3 is definition 6', v.q3, 67.5);
  close('median', v.median, 45);
  const w = wilsonInterval(3, 8);
  close(
    'Wilson lower uses 3.5 of 8 when one price ties',
    priceVerdict(40, at([20, 30, 35, 40, 50, 60, 70, 80]), { series: flat, month: '2022-02' })
      .cheaperInterval.lower,
    wilsonInterval(3.5, 8).lower,
  );
  check('Wilson for a plain share still matches stats', w.lower < 0.375 && w.upper > 0.375);
  check('margin is at least 1', v.margin >= 1);
  check(
    'dearer interval mirrors the cheaper one',
    Math.abs(v.dearerInterval.lower - (1 - v.cheaperInterval.upper)) < 1e-12,
  );
}
check('empty list gives null', priceVerdict(35, []) === null);
{
  const visits = steder.flatMap(p =>
    p.besog.filter(b => b.pris != null).map(b => ({ dato: b.dato, pris: b.pris })),
  );
  const v = priceVerdict(40, visits);
  check(
    'defaults: month is the latest month and series is bread and bakery',
    v.month === senesteMaaned && v.n === visits.length,
  );
  const series = priser.brod.data;
  const first = visits.find(x => x.dato.slice(0, 7) === '2022-02');
  close(
    'defaults: a February 2022 visit moves by the bread series',
    v.prices[visits.indexOf(first)],
    (first.pris * series[senesteMaaned]) / series['2022-02'],
  );
  close('defaults: the shares always sum to 1', v.cheaperShare + v.dearerShare, 1);
  const old = priceVerdict(40, visits, { month: '2022-06' });
  check(
    'a 2022 price is judged at 2022 level: fewer prices above 40 than today',
    old.above <= v.above,
    `${old.above} vs ${v.above}`,
  );
}

console.log(`tjek_pris: ok ${ok}, fail ${fail}`);
process.exit(fail ? 1 : 0);
