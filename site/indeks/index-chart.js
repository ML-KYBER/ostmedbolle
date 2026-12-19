import { svgElement } from './dom.js';
import { decimalYear } from './stats.js';
import { kr, periodName, whole } from './format.js';
import { ENOUGH_VISITS } from './facts.js';
import { addHit } from './tooltip.js';
import { basis, priser } from './data.js';

const REAL_YEAR = basis.slice(0, 4);

const meanOver = (series, year) => {
  const values = Object.entries(series)
    .filter(([month]) => month.startsWith(year))
    .map(([, v]) => v);
  return values.reduce((s, v) => s + v, 0) / values.length;
};

const ratioSeries = (top, bottom) =>
  Object.fromEntries(Object.keys(top).map(month => [month, top[month] / bottom[month]]));

const referenceLines = (real, baseYear) => {
  const cpi = priser.alt.data,
    lines = { alt: cpi, brod: priser.brod.data };
  return Object.entries(lines).map(([key, series]) => {
    const used = real ? ratioSeries(series, cpi) : series,
      base = meanOver(used, String(baseYear));
    return {
      key,
      name: priser[key].kort,
      points: Object.entries(used)
        .filter(([month]) => month >= `${baseYear}-01`)
        .map(([month, v]) => [decimalYear(`${month}-15`), (100 * v) / base]),
    };
  });
};

export const chartData = (facts, models, real) => {
  const model = real ? models.real : models.index,
    baseYear = facts.periods[0].years[0],
    baseYearFacts = facts.years.find(y => y.year === baseYear),
    middle = years => (years[0] + years.at(-1) + 1) / 2;
  return {
    baseYear,
    lastYear: facts.years.at(-1).year,
    index: model.periods.map(p => ({
      x: middle(p.years),
      years: p.years,
      n: p.n,
      value: 100 * p.ratio,
      band: p.bootstrap && { lower: 100 * p.bootstrap.lower, upper: 100 * p.bootstrap.upper },
      guide: p.hc3 && { lower: 100 * p.hc3.lower, upper: 100 * p.hc3.upper },
      few: p.n < ENOUGH_VISITS,
    })),
    medians: facts.years.map(y => ({
      x: y.year + 0.5,
      year: y.year,
      n: y.n,
      price: real ? y.realMedian : y.median,
      value:
        100 * (real ? y.realMedian / baseYearFacts.realMedian : y.median / baseYearFacts.median),
    })),
    references: referenceLines(real, baseYear),
  };
};

const domainOf = data => {
  const values = [
    ...data.index.flatMap(p => [
      p.value,
      p.guide?.lower,
      p.guide?.upper,
      p.band?.lower,
      p.band?.upper,
    ]),
    ...data.medians.map(m => m.value),
    ...data.references.flatMap(r => r.points.map(([, v]) => v)),
  ].filter(Number.isFinite);
  return [
    Math.floor((Math.min(...values) - 2) / 10) * 10,
    Math.ceil((Math.max(...values) + 2) / 10) * 10,
  ];
};

export const drawIndexChart = (box, data, { real }) => {
  const width = Math.max(288, box.clientWidth),
    height = width < 520 ? 300 : 340,
    m = { l: 34, r: 8, t: 16, b: 28 },
    [low, high] = domainOf(data),
    x = t =>
      m.l + ((t - data.baseYear) / (data.lastYear + 1 - data.baseYear)) * (width - m.l - m.r),
    y = v => m.t + (1 - (v - low) / (high - low)) * (height - m.t - m.b),
    path = points =>
      points.map(([a, b], i) => `${i ? 'L' : 'M'}${x(a).toFixed(1)} ${y(b).toFixed(1)}`).join('');
  const svg = svgElement('svg', {
    viewBox: `0 0 ${width} ${height}`,
    role: 'img',
    'aria-label': `Bolleindekset ${real ? 'realt' : 'nominelt'}, ${data.baseYear} = 100, med 95\u00a0% sikkerhed`,
  });
  const step = high - low > 60 ? 20 : 10;
  for (let v = low; v <= high; v += step)
    svg.append(
      svgElement('line', {
        x1: m.l,
        x2: width - m.r,
        y1: y(v),
        y2: y(v),
        class: v === 100 ? 'gitter nul' : 'gitter',
      }),
      svgElement(
        'text',
        { x: m.l - 6, y: y(v) + 4, 'text-anchor': 'end', class: 'akse' },
        String(v),
      ),
    );
  for (let year = data.baseYear; year <= data.lastYear; year++)
    svg.append(
      svgElement('line', { x1: x(year), x2: x(year), y1: m.t, y2: height - m.b, class: 'gitter' }),
      svgElement(
        'text',
        { x: x(year + 0.5), y: height - m.b + 17, 'text-anchor': 'middle', class: 'akse aar' },
        String(year),
      ),
    );
  const banded = data.index.filter(p => p.band || p.value === 100);
  if (data.index.every(p => p.band || p.value === 100))
    svg.append(
      svgElement('path', {
        d: `${path(banded.map(p => [p.x, p.band ? p.band.upper : p.value]))}${path(
          [...banded].reverse().map(p => [p.x, p.band ? p.band.lower : p.value]),
        ).replace('M', 'L')}Z`,
        class: 'baand',
      }),
    );
  for (const line of data.references)
    svg.append(svgElement('path', { d: path(line.points), class: `ref ref-${line.key}` }));
  data.index.slice(1).forEach((p, i) => {
    const q = data.index[i];
    svg.append(
      svgElement('line', {
        x1: x(q.x),
        y1: y(q.value),
        x2: x(p.x),
        y2: y(p.value),
        class: `bolle-linje${p.few ? ' usikker' : ''}`,
      }),
    );
  });
  for (const median of data.medians)
    svg.append(
      svgElement('circle', { cx: x(median.x), cy: y(median.value), r: 4, class: 'aabent' }),
    );
  for (const p of data.index)
    svg.append(
      svgElement('circle', {
        cx: x(p.x),
        cy: y(p.value),
        r: 5,
        class: `bolle-punkt${p.few ? ' usikker' : ''}`,
      }),
    );
  const last = data.index.at(-1),
    ends = data.references
      .map(r => ({ name: r.name, y: y(r.points.at(-1)[1]) }))
      .sort((p, q) => p.y - q.y);
  svg.append(
    svgElement(
      'text',
      { x: x(last.x), y: y(last.value) - 12, 'text-anchor': 'end', class: 'lbl' },
      'Bollen',
    ),
    ...ends.map((end, i) =>
      svgElement(
        'text',
        {
          x: width - m.r,
          y: i ? Math.max(end.y + 16, ends[0].y + 14) : end.y - 8,
          'text-anchor': 'end',
          class: 'lbl',
        },
        end.name,
      ),
    ),
  );
  const hits = svgElement('g');
  for (const p of data.index)
    addHit(hits, x(p.x), y(p.value), {
      label: `${periodName(p.years)}: indeks ${whole(p.value)}${p.band ? `, 95\u00a0%: ${whole(p.band.lower)} til ${whole(p.band.upper)}` : ''}, ${p.n} besøg`,
      title: periodName(p.years),
      lines: [
        `Indeks ${whole(p.value)}`,
        ...(p.band ? [`95\u00a0%: ${whole(p.band.lower)} til ${whole(p.band.upper)}`] : []),
        `${p.n} besøg`,
        ...(p.few ? ['Få besøg: tallet er usikkert'] : []),
      ],
    });
  for (const median of data.medians)
    addHit(hits, x(median.x), y(median.value), {
      radius: 8,
      label: `${median.year}: typisk ${kr(median.price)}${real ? ` i ${REAL_YEAR}-kroner` : ''}, ${median.n} besøg`,
      title: String(median.year),
      lines: [
        `Typisk ${kr(median.price)}${real ? ` i ${REAL_YEAR}-kroner` : ''}`,
        `${median.n} besøg`,
      ],
    });
  svg.append(hits);
  box.replaceChildren(svg);
};
