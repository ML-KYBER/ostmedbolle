import { makeSvg } from '../assets/js/core/elements.js';
import { decimalYear } from './stats.js';
import { kr, periodName, whole } from './format.js';
import { ENOUGH_VISITS } from './facts.js';
import { addHit } from './tooltip.js';
import { basis, priser } from './data.js';

const REAL_YEAR = basis.slice(0, 4);

const meanOver = (series, year) => {
  const values = Object.entries(series)
    .filter(([month]) => month.startsWith(year))
    .map(([, value]) => value);
  return values.reduce((sum, value) => sum + value, 0) / values.length;
};

const ratioSeries = (top, bottom) =>
  Object.fromEntries(Object.keys(top).map(month => [month, top[month] / bottom[month]]));

const referenceLines = (real, baseYear) => {
  const cpi = priser.alt.data;
  const lines = { alt: cpi, brod: priser.brod.data };
  return Object.entries(lines).flatMap(([key, series]) => {
    const used = real ? ratioSeries(series, cpi) : series;
    const base = meanOver(used, String(baseYear));
    if (!Number.isFinite(base)) return [];
    return {
      key,
      name: priser[key].kort,
      points: Object.entries(used)
        .filter(([month]) => month >= `${baseYear}-01`)
        .map(([month, value]) => [decimalYear(`${month}-15`), (100 * value) / base]),
    };
  });
};

export const chartData = (facts, models, real) => {
  const model = real ? models.real : models.index;
  const baseYear = facts.periods[0].years[0];
  const baseYearFacts = facts.years.find(entry => entry.year === baseYear);
  const middle = years => (years[0] + years.at(-1) + 1) / 2;
  return {
    baseYear,
    lastYear: facts.years.at(-1).year,
    index: model.periods.map(period => ({
      x: middle(period.years),
      years: period.years,
      n: period.n,
      value: 100 * period.ratio,
      band: period.bootstrap && {
        lower: 100 * period.bootstrap.lower,
        upper: 100 * period.bootstrap.upper,
      },
      guide: period.hc3 && { lower: 100 * period.hc3.lower, upper: 100 * period.hc3.upper },
      few: period.n < ENOUGH_VISITS,
    })),
    medians: facts.years.map(entry => ({
      x: entry.year + 0.5,
      year: entry.year,
      n: entry.n,
      price: real ? entry.realMedian : entry.median,
      value:
        100 *
        (real ? entry.realMedian / baseYearFacts.realMedian : entry.median / baseYearFacts.median),
    })),
    references: referenceLines(real, baseYear),
  };
};

const domainOf = data => {
  const values = [
    ...data.index.flatMap(point => [
      point.value,
      point.guide?.lower,
      point.guide?.upper,
      point.band?.lower,
      point.band?.upper,
    ]),
    ...data.medians.map(point => point.value),
    ...data.references.flatMap(line => line.points.map(([, value]) => value)),
  ].filter(Number.isFinite);
  return [
    Math.floor((Math.min(...values) - 2) / 10) * 10,
    Math.ceil((Math.max(...values) + 2) / 10) * 10,
  ];
};

const layout = (data, width) => {
  const height = width < 520 ? 300 : 340;
  const margin = { l: 34, r: 8, t: 16, b: 28 };
  const [low, high] = domainOf(data);
  const x = year =>
    margin.l +
    ((year - data.baseYear) / (data.lastYear + 1 - data.baseYear)) * (width - margin.l - margin.r);
  const y = value => margin.t + (1 - (value - low) / (high - low)) * (height - margin.t - margin.b);
  const path = points =>
    points.map(([a, b], i) => `${i ? 'L' : 'M'}${x(a).toFixed(1)} ${y(b).toFixed(1)}`).join('');
  return { width, height, margin, low, high, x, y, path };
};

const drawGrid = (svg, data, { width, height, margin, low, high, x, y }) => {
  const step = high - low > 60 ? 20 : 10;
  for (let value = low; value <= high; value += step)
    svg.append(
      makeSvg('line', {
        x1: margin.l,
        x2: width - margin.r,
        y1: y(value),
        y2: y(value),
        class: value === 100 ? 'gitter nul' : 'gitter',
      }),
      makeSvg(
        'text',
        { x: margin.l - 6, y: y(value) + 4, 'text-anchor': 'end', class: 'akse' },
        String(value),
      ),
    );
  for (let year = data.baseYear; year <= data.lastYear; year++)
    svg.append(
      makeSvg('line', {
        x1: x(year),
        x2: x(year),
        y1: margin.t,
        y2: height - margin.b,
        class: 'gitter',
      }),
      makeSvg(
        'text',
        {
          x: x(year + 0.5),
          y: height - margin.b + 17,
          'text-anchor': 'middle',
          class: 'akse aar',
        },
        String(year),
      ),
    );
};

// The band is only drawn when every period after the base year has its interval.
const drawBand = (svg, points, { path }) => {
  if (!points.every(point => point.band || point.value === 100)) return;
  const upper = points.map(point => [point.x, point.band ? point.band.upper : point.value]);
  const lower = [...points]
    .reverse()
    .map(point => [point.x, point.band ? point.band.lower : point.value]);
  svg.append(
    makeSvg('path', {
      d: `${path(upper)}${path(lower).replace('M', 'L')}Z`,
      class: 'baand',
    }),
  );
};

const drawBun = (svg, data, { x, y }) => {
  data.index.slice(1).forEach((point, i) => {
    const before = data.index[i];
    svg.append(
      makeSvg('line', {
        x1: x(before.x),
        y1: y(before.value),
        x2: x(point.x),
        y2: y(point.value),
        class: `bolle-linje${point.few ? ' usikker' : ''}`,
      }),
    );
  });
  for (const median of data.medians)
    svg.append(makeSvg('circle', { cx: x(median.x), cy: y(median.value), r: 4, class: 'aabent' }));
  for (const point of data.index)
    svg.append(
      makeSvg('circle', {
        cx: x(point.x),
        cy: y(point.value),
        r: 5,
        class: `bolle-punkt${point.few ? ' usikker' : ''}`,
      }),
    );
};

const drawNames = (svg, data, { width, margin, x, y }) => {
  const last = data.index.at(-1);
  const ends = data.references
    .map(line => ({ name: line.name, y: y(line.points.at(-1)[1]) }))
    .sort((a, b) => a.y - b.y);
  svg.append(
    makeSvg(
      'text',
      { x: x(last.x), y: y(last.value) - 12, 'text-anchor': 'end', class: 'lbl' },
      'Bollen',
    ),
    ...ends.map((end, i) =>
      makeSvg(
        'text',
        {
          x: width - margin.r,
          y: i ? Math.max(end.y + 16, ends[0].y + 14) : end.y - 8,
          'text-anchor': 'end',
          class: 'lbl',
        },
        end.name,
      ),
    ),
  );
};

const bandText = band => `95\u00a0%: ${whole(band.lower)} til ${whole(band.upper)}`;

const hitsFor = (data, { x, y }, real) => {
  const hits = makeSvg('g');
  for (const point of data.index)
    addHit(hits, x(point.x), y(point.value), {
      label: `${periodName(point.years)}: indeks ${whole(point.value)}${point.band ? `, ${bandText(point.band)}` : ''}, ${point.n} besøg`,
      title: periodName(point.years),
      lines: [
        `Indeks ${whole(point.value)}`,
        ...(point.band ? [bandText(point.band)] : []),
        `${point.n} besøg`,
        ...(point.few ? ['Få besøg: tallet er usikkert'] : []),
      ],
    });
  for (const median of data.medians) {
    const price = `${kr(median.price)}${real ? ` i ${REAL_YEAR}-kroner` : ''}`;
    addHit(hits, x(median.x), y(median.value), {
      radius: 8,
      label: `${median.year}: typisk ${price}, ${median.n} besøg`,
      title: String(median.year),
      lines: [`Typisk ${price}`, `${median.n} besøg`],
    });
  }
  return hits;
};

export const drawIndexChart = (box, data, { real }) => {
  const chart = layout(data, Math.max(288, box.clientWidth));
  const svg = makeSvg('svg', {
    viewBox: `0 0 ${chart.width} ${chart.height}`,
    role: 'img',
    'aria-label': `Bolleindekset ${real ? 'realt' : 'nominelt'}, ${data.baseYear} = 100, med 95\u00a0% sikkerhed`,
  });
  drawGrid(svg, data, chart);
  drawBand(svg, data.index, chart);
  for (const line of data.references)
    svg.append(makeSvg('path', { d: chart.path(line.points), class: `ref ref-${line.key}` }));
  drawBun(svg, data, chart);
  drawNames(svg, data, chart);
  svg.append(hitsFor(data, chart, real));
  box.replaceChildren(svg);
};
