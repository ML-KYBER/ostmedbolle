import { readFileSync } from 'node:fs';
import path from 'node:path';
import { ROOT } from '../paths.mjs';

export const fixture = JSON.parse(
  readFileSync(path.join(ROOT, 'tests/fixtures/price-index-reference.json'), 'utf8'),
);

export const plain = value => JSON.parse(JSON.stringify(value).replaceAll('\u00a0', ' '));

const minus = text => text.replace('-', '−');

export const comma = (value, digits = 1) => {
  const text = value.toFixed(digits);
  return minus(Number(text) === 0 ? Math.abs(value).toFixed(digits) : text).replace('.', ',');
};

const round = value => Math.sign(value) * Math.round(Math.abs(value) + 1e-12);

export const whole = value => {
  const rounded = Math.round(value);
  return rounded < 0 ? `−${-rounded}` : `${Math.abs(rounded)}`;
};

export const kroner = value => {
  if (Number.isInteger(value)) return `${value}`;
  return Number.isInteger(value * 2) ? value.toFixed(1).replace('.', ',') : `${Math.round(value)}`;
};

export const kr = value => `${kroner(value)} kr.`;
export const pct = ratio => (ratio - 1) * 100;

const listOf = items =>
  items.length > 1 ? `${items.slice(0, -1).join(', ')} og ${items.at(-1)}` : items[0];

const side = ({ lower, upper }) => {
  if (lower > 1) return 1;
  return upper < 1 ? -1 : 0;
};

const WORDS = { 1: 'mere end', 0: 'omtrent som', '-1': 'mindre end' };

export const nominal = fixture.index.nominal.effects;
const trend = fixture.trend.nominal.effects.trend;
const by = key => fixture.trendBy[key].effects.trend;
const latest = nominal['period:2024'];
export const visits = fixture.visits;
const prices = visits.map(v => v.pris);
const names = {
  alt: 'Alle priser',
  brod: 'Brød og bagværk',
  ost: 'Ost',
  smor: 'Smør',
  kaffe: 'Kaffe',
  cafe: 'Caféer og restauranter',
};

const yearly = effect =>
  `${comma(pct(effect.ratio))} % om året (${comma(pct(effect.bootstrap.lower))} til ${comma(pct(effect.bootstrap.upper))} %)`;

const areaHeading = (named, dearer, cheaper) => {
  if (!named.length) return 'Ingen områder skiller sig tydeligt ud';
  if (dearer.length && cheaper.length)
    return `${listOf(dearer)} er dyrere og ${listOf(cheaper)} billigere end Nørrebro`;
  return `${listOf(named)} er ${dearer.length ? 'dyrere' : 'billigere'} end Nørrebro`;
};

const strengthOf = (rho, lower, upper) => {
  if (lower <= 0 && upper >= 0) return 'ikke tydeligt';
  if (Math.abs(rho) < 0.3) return 'kun svagt';
  return Math.abs(rho) < 0.5 ? 'moderat' : 'stærkt';
};

const priceTexts = () => {
  const out = [];
  out.push(['#typisk', kr(fixture.quantiles['0.5'])]);
  out.push([
    '#spaend',
    `Halvdelen af de ${prices.length} boller kostede mellem ${kroner(fixture.quantiles['0.25'])} og ${kr(fixture.quantiles['0.75'])} Den billigste kostede ${kr(Math.min(...prices))} hos`,
  ]);
  out.push(['#spaend', `Den dyreste kostede ${kr(Math.max(...prices))} hos`]);
  return out;
};

const checkerText = () => {
  const out = [];
  const today = fixture.todayLevel.prices;
  const price = 40;
  const below = today.filter(p => p < price - 1e-9).length;
  const equal = today.filter(p => Math.abs(p - price) <= 1e-9).length;
  const cheaper = Math.round(((below + equal / 2) / today.length) * 100);
  out.push([
    '#tjek-dom',
    `Af ${today.length} boller var ${cheaper} % billigere og ${100 - cheaper} % dyrere end din, regnet i dagens priser`,
  ]);
  return out;
};

const indexTexts = () => {
  const out = [];
  out.push(['#tid-h', 'Bolleindekset, 2022 = 100']);
  out.push([
    '#tid-tal',
    `En bolle fra samme område og med samme score er ${side(latest.bootstrap) > 0 ? 'steget' : 'faldet'} ${whole(Math.abs(pct(latest.ratio)))} % fra 2022 til 2024. Med 95 % sikkerhed mellem ${whole(pct(latest.bootstrap.lower))} og ${whole(pct(latest.bootstrap.upper))} %.`,
  ]);
  const capital = text => text[0].toUpperCase() + text.slice(1);
  out.push([
    '#tid-sammen',
    `${capital(WORDS[side(by('alt').bootstrap)])} priserne generelt. ${capital(WORDS[side(by('brod').bootstrap)])} brød og bagværk. Regnet over alle ${prices.length} besøg steg bollen ${yearly(trend)}. Fratrukket priserne generelt: ${yearly(by('alt'))}. Fratrukket brød og bagværk: ${yearly(by('brod'))}.`,
  ]);
  out.push([
    '#foelsom',
    `Uden de dyreste boller (over 55 kr.) bliver indekset ${whole(100 * fixture.index.upTo55.effects['period:2024'].ratio)}.`,
  ]);
  return out;
};

const ingredientTexts = () => {
  const out = [];
  const made = [
    ['brod', 'brød'],
    ['ost', 'ost'],
    ['smor', 'smør'],
  ];
  const groups = { 1: [], 0: [], '-1': [] };
  for (const [key, word] of made) groups[side(by(key).bootstrap)].push(word);
  const full = ['1', '0', '-1'].find(s => groups[s].length === made.length);
  out.push([
    '#ing-h',
    full
      ? `Bollen steg ${WORDS[full]} det, den er lavet af`
      : `Bollen steg ${['1', '0', '-1']
          .filter(s => groups[s].length)
          .map(s => `${WORDS[s]} ${listOf(groups[s])}`)
          .join(', ')}`,
  ]);
  const y22 = fixture.yearly['2022'];
  const y24 = fixture.yearly['2024'];
  out.push([
    '#kit',
    `kostede typisk ${kr(y22.kit)} i 2022 (${y22.kitN} besøg) og ${kr(y24.kit)} i 2024 (${y24.kitN} besøg).`,
  ]);
  return out;
};

const areaTexts = () => {
  const out = [];
  const named = Object.entries(fixture.holm)
    .filter(([key, p]) => p <= 0.05 && side(nominal[key].bootstrap))
    .map(([key]) => key.slice(5));
  const dearer = named.filter(a => nominal[`area:${a}`].ratio > 1);
  const cheaperAreas = named.filter(a => nominal[`area:${a}`].ratio < 1);
  out.push(['#omr-h', areaHeading(named, dearer, cheaperAreas)]);
  for (const a of named) {
    const e = nominal[`area:${a}`];
    const up = e.ratio > 1;
    const low = up ? pct(e.bootstrap.lower) : 100 * (1 - e.bootstrap.upper);
    const high = up ? pct(e.bootstrap.upper) : 100 * (1 - e.bootstrap.lower);
    out.push([
      '#omr-model',
      `${a} ${whole(Math.abs(pct(e.ratio)))} % ${up ? 'dyrere' : 'billigere'} (95 %: ${whole(low)} til ${whole(high)} %)`,
    ]);
  }
  return out;
};

const valueTexts = () => {
  const out = [];
  const bands = fixture.wilson;
  const best = bands.reduce((p, q) => (q.k / q.n > p.k / p.n ? q : p));
  const contrast = other => {
    const pair = fixture.newcombe.find(
      n => (n.a === best.band && n.b === other.band) || (n.b === best.band && n.a === other.band),
    );
    return pair.a === best.band ? pair.lower > 0 : pair.upper < 0;
  };
  out.push([
    '#vaerdi-h',
    `${bands.every(b => b === best || contrast(b)) ? 'Størst chance for en god bolle til' : 'Flest gode boller til'} ${best.band} kr.`,
  ]);
  const { rho, lower, upper } = fixture.spearman;
  const strength = strengthOf(rho, lower, upper);
  out.push([
    '#korr',
    `hænger ${strength} sammen (Spearmans ρ er ${comma(rho, 2)}, og med omtrent 95 % sikkerhed ligger den mellem ${comma(lower, 2)} og ${comma(upper, 2)}).`,
  ]);
  return out;
};

const methodTexts = () => {
  const out = [];
  out.push([
    '#metode-data',
    `${prices.length} besøg. ${fixture.missing} besøg mangler en pris. To steder har priser fra mere end ét besøg.`,
  ]);
  out.push([
    '#metode-hc3',
    `For 2024 giver den ${whole(pct(latest.hc3.lower))} til ${whole(pct(latest.hc3.upper))} %, bootstrap giver ${whole(pct(latest.bootstrap.lower))} til ${whole(pct(latest.bootstrap.upper))} %.`,
  ]);
  const score = nominal.score;
  out.push([
    '#metode-score',
    `${comma(pct(score.ratio))} %, med 95 % sikkerhed mellem ${comma(pct(score.bootstrap.lower))} og ${comma(pct(score.bootstrap.upper))} %.`,
  ]);
  const ties = prices.filter(p => p === fixture.quantiles['0.5']).length;
  out.push(['#metode-ens', `${ties} boller kostede præcis ${kr(fixture.quantiles['0.5'])}`]);
  return out;
};

/** The sentences the page has to say, worked out from the reference numbers. */
export const expectedText = () =>
  [
    priceTexts,
    checkerText,
    indexTexts,
    ingredientTexts,
    areaTexts,
    valueTexts,
    methodTexts,
  ].flatMap(part => part());

const arrow = value => {
  if (value > 0) return '▲ ';
  return value < 0 ? '▼ ' : '';
};

export const expectedBars = () =>
  [
    ['Bollen med ost', trend.ratio],
    ...Object.keys(names).map(k => [names[k], trend.ratio / by(k).ratio]),
  ].map(([name, ratio]) => {
    const value = round(pct(ratio) * 10) / 10;
    return [name, `${arrow(value)}${comma(Math.abs(value))} %`];
  });

const range = e => `${whole(100 * e.bootstrap.lower)} til ${whole(100 * e.bootstrap.upper)}`;

const indexCells = year => {
  if (year === '2022') return ['100', 'basis', '100', 'basis'];
  if (year === '2026') return [];
  const real = fixture.index.real.effects;
  const period = year === '2025' ? 'period:2025-2026' : `period:${year}`;
  const span = year === '2025' ? ' (2025 til 2026)' : '';
  return [
    `${whole(100 * nominal[period].ratio)}${span}`,
    range(nominal[period]),
    `${whole(100 * real[period].ratio)}${span}`,
    range(real[period]),
  ];
};

export const expectedTable = () => {
  const interval = i => (i ? `${kroner(i.lower)} til ${kr(i.upper)}` : 'for få');
  const rows = [];
  for (const [year, y] of Object.entries(fixture.yearly)) {
    const cells = [
      year,
      String(y.n),
      kr(y.median),
      interval(fixture.medianIntervals[year]),
      kr(y.min),
      kr(y.max),
      y.kit != null ? `${kr(y.kit)} (${y.kitN})` : '',
    ];
    cells.push(...indexCells(year));
    cells.push(`${comma(y.cpi.alt)}${year === '2026' ? ' (11 mdr.)' : ''}`);
    rows.push(cells);
  }
  rows.push([
    'Alle år',
    String(prices.length),
    kr(fixture.quantiles['0.5']),
    interval(fixture.medianIntervals.all),
    kr(Math.min(...prices)),
    kr(Math.max(...prices)),
    ...Array(6).fill(''),
  ]);
  return rows;
};
