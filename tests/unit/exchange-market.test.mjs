import { cpi } from '../../site/boersen/cpi.js';
import { buildMarket } from '../../site/boersen/market.js';
import { steder } from '../../site/kort/steder.js';
import { createSuite } from '../support/suite.mjs';

const { check, finish } = createSuite();

const now = new Date('2026-12-11T12:00:00');
const market = buildMarket(steder, now);
const { tickers, sectors, index, winners, losers, stats } = market;
const bySlug = slug => tickers.find(ticker => ticker.slug === slug);

const priced = steder.filter(place => place.besog.some(visit => visit.pris != null));
check(
  'every priced place has a ticker',
  priced.every(place => bySlug(place.slug)),
);
check('ticker count matches priced places', tickers.length === priced.length);
check(
  'unpriced places have no ticker',
  steder.every(place => priced.includes(place) || !bySlug(place.slug)),
);
const symbols = tickers.map(ticker => ticker.symbol);
check('symbols are unique', new Set(symbols).size === symbols.length);
check(
  'symbols are 3 or 4 capital letters',
  symbols.every(symbol => /^[A-Z]{3,4}$/.test(symbol)),
);
check(
  'kurs lies between 0.5 and 6',
  tickers.every(ticker => ticker.kurs > 0.5 && ticker.kurs <= 6),
);
check(
  'kurs 1 to 6 for all but the one 0.8 visit',
  tickers.filter(ticker => ticker.kurs < 1).length <= 1,
);
check(
  'pris is a positive number',
  tickers.every(ticker => typeof ticker.pris === 'number' && ticker.pris > 0),
);
check(
  'tickers sorted by kurs descending',
  tickers.every((t, i) => !i || tickers[i - 1].kurs >= t.kurs),
);
check(
  'valueRatio is pris per point',
  tickers.every(ticker => Math.abs(ticker.valueRatio - ticker.pris / ticker.kurs) <= 0.0501),
);
check(
  'every ticker has the fixed fields',
  tickers.every(ticker =>
    [
      'slug',
      'navn',
      'by',
      'symbol',
      'region',
      'kurs',
      'pris',
      'prisKit',
      'valueRatio',
      'change',
      'visits',
      'latest',
      'series',
    ].every(key => key in ticker),
  ),
);
check(
  'latest has its fields',
  tickers.every(
    ticker =>
      ['dato', 'bmo', 'pris', 'ostetype', 'link'].every(key => key in ticker.latest) &&
      ticker.latest.bmo === ticker.kurs,
  ),
);
check(
  'series oldest first',
  tickers.every(ticker => ticker.series.every((v, i) => !i || ticker.series[i - 1].dato <= v.dato)),
);
check(
  'visits equals series length',
  tickers.every(ticker => ticker.visits === ticker.series.length),
);
check(
  'change null only for single visits',
  tickers.every(ticker => (ticker.change === null) === ticker.visits < 2),
);

const rondo = bySlug('rondo');
const rondoVisits = steder
  .find(place => place.slug === 'rondo')
  .besog.toSorted((a, b) => (a.dato < b.dato ? -1 : 1));
check('Rondo has two visits', rondo.visits === 2 && rondo.series.length === 2);
check('Rondo series oldest first', rondo.series[0].dato < rondo.series[1].dato);
check(
  'Rondo change is latest minus previous bmo',
  Math.abs(rondo.change - (rondoVisits[1].bmo - rondoVisits[0].bmo)) < 0.001,
);
check('Rondo kurs is its latest bmo', rondo.kurs === rondoVisits[1].bmo);
check('Rondo changePris', rondo.changePris === rondoVisits[1].pris - rondoVisits[0].pris);

check('Rondo is kbh', rondo.region === 'kbh');
check('Rom is verden', bySlug('marigold').region === 'verden');
check('Aarhus is dk', bySlug('la-cabra-bakery').region === 'dk');
check(
  'Dunkerque, Paris, Bali are verden',
  tickers
    .filter(t => ['Dunkerque', 'Paris', 'Bali', 'Berlin', 'Nuuk', 'Oaxaca'].includes(t.by))
    .every(t => t.region === 'verden'),
);
check(
  'regions are known',
  tickers.every(ticker => ['kbh', 'dk', 'verden'].includes(ticker.region)),
);

check(
  'sector counts sum to ticker count',
  sectors.reduce((sum, sector) => sum + sector.count, 0) === tickers.length,
);
check('Nørrebro sector is first', sectors[0].by === 'Nørrebro');
check(
  'sectors sorted by count',
  sectors.every((s, i) => !i || sectors[i - 1].count >= s.count),
);
check(
  'sector names include the two fixed ones',
  ['Resten af Danmark', 'Udlandet'].every(name => sectors.some(s => s.by === name)),
);
check(
  'sector fields',
  sectors.every(s =>
    ['by', 'region', 'count', 'medianPris', 'meanKurs', 'change'].every(key => key in s),
  ),
);

check('index starts at 2022 H1', index[0].period === '2022 H1');
check('index last period contains now', index.at(-1).period === '2026 H2');
check(
  'index ascending and consecutive',
  index.every((row, i) => !i || row.period > index[i - 1].period),
);
check(
  'index count sums to visits',
  index.reduce((sum, row) => sum + row.count, 0) === tickers.reduce((sum, t) => sum + t.visits, 0),
);
check(
  'index rows carry numbers',
  index.every(row => row.medianPris > 0 && row.meanKurs > 0),
);
check(
  'index with now in H1 ends in H1',
  buildMarket(steder, new Date('2027-03-01T12:00:00')).index.at(-1).period === '2027 H1',
);

check(
  'winners sorted descending and positive',
  winners.length <= 5 &&
    winners.length === Math.min(5, tickers.filter(t => t.change > 0).length) &&
    winners.every((t, i) => t.change > 0 && (!i || winners[i - 1].change >= t.change)),
);
check(
  'losers sorted ascending and negative',
  losers.length <= 5 &&
    losers.length === Math.min(5, tickers.filter(t => t.change < 0).length) &&
    losers.every((t, i) => t.change < 0 && (!i || losers[i - 1].change <= t.change)),
);

check('stats count', stats.count === tickers.length);
check(
  'stats dates',
  /^\d{4}-\d\d-\d\d$/.test(stats.first) &&
    /^\d{4}-\d\d-\d\d$/.test(stats.last) &&
    stats.first < stats.last,
);
check(
  'stats medianPris and meanKurs',
  stats.medianPris > 0 && stats.meanKurs > 1 && stats.meanKurs < 6,
);

check('cpi has source and date field', typeof cpi.kilde === 'string' && 'hentet' in cpi);
if (cpi.hentet) {
  for (const key of ['total', 'broed']) {
    const series = cpi.serier[key];
    check(`cpi ${key} has 48 months or more`, series.length >= 48);
    check(
      `cpi ${key} ascending`,
      series.every((row, i) => !i || series[i - 1][0] < row[0]),
    );
    check(
      `cpi ${key} values between 60 and 200`,
      series.every(row => row[1] >= 60 && row[1] <= 200),
    );
  }
}

const [somewhere] = steder;
const tickerOf = besog => buildMarket([{ ...somewhere, besog }], now).tickers[0];
// The list is newest first, also for two visits on one day.
const sameDay = tickerOf([
  { dato: '2026-05-01', pris: 51, prisKit: 100, bmo: 5, ostetype: 'Ny', link: null },
  { dato: '2026-05-01', pris: 41, prisKit: 95, bmo: 4, ostetype: 'Gammel', link: null },
]);
check(
  'two visits on one day: every field comes from the latest one',
  sameDay.pris === 51 && sameDay.kurs === 5 && sameDay.prisKit === 100,
  `${sameDay.pris} ${sameDay.kurs} ${sameDay.prisKit}`,
);
check(
  'two visits on one day: the card shows the latest one',
  sameDay.latest.ostetype === 'Ny' && sameDay.series.at(-1).pris === 51,
);
check('two visits on one day: the change is from the older one', sameDay.change === 1);
const pointless = tickerOf([{ dato: '2026-05-01', pris: 40, bmo: 0 }]);
check('a score of zero gives no price per point', pointless.valueRatio === null);

finish();
