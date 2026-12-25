import { addElement, createSvg } from '../dom.js';
import { formatNumber } from '../format.js';
import { drawGrid } from './axes.js';
import { inflationRows, niceTicks } from './data.js';
import { addTable } from './table.js';

const BUN = { key: 'bolle', className: 'kurve-bolle', name: 'Bollen' };
const BREAD = { key: 'brod', className: 'kurve-brod', name: 'Brød i Danmark' };
const LABEL_GAP = 15;

const layout = (width, rows, hasBread) => {
  const nameRoom = width < 480 ? 104 : 112;
  const margin = { l: 38, r: hasBread ? nameRoom : 16, t: 14, b: 30 };
  const height = Math.max(240, Math.min(380, width * 0.55));
  const plotWidth = width - margin.l - margin.r;
  const plotHeight = height - margin.t - margin.b;
  const values = rows.flatMap(row => [row.bolle, row.brod]).filter(value => value != null);
  const ticks = niceTicks(Math.min(...values) - 2, Math.max(...values) + 2, 5);
  const low = ticks[0];
  const high = ticks.at(-1);
  const toX = index =>
    margin.l + (rows.length > 1 ? (index / (rows.length - 1)) * plotWidth : plotWidth / 2);
  const toY = value => margin.t + (1 - (value - low) / (high - low)) * plotHeight;
  return { width, height, margin, plotWidth, ticks, toX, toY };
};

const axisLabel = (period, width) => {
  if (width >= 600) return period;
  return width < 400 ? `’${period.slice(2, 4)}` : period.slice(0, 4);
};

// A narrow chart names each year once, a wide one as many half years as fit.
const drawPeriods = (svg, rows, { width, height, plotWidth, toX }) => {
  const narrow = width < 600;
  const step = Math.ceil((rows.length * 56) / plotWidth);
  rows.forEach((row, index) => {
    if (narrow ? row.period.endsWith('H1') : index % step === 0)
      createSvg(
        'text',
        { class: 'kurve-akse', x: toX(index), y: height - 8, 'text-anchor': 'middle' },
        svg,
        axisLabel(row.period, width),
      );
  });
};

const drawLine = (svg, rows, { key, className, name }, { toX, toY }) => {
  const points = rows
    .map((row, index) => [toX(index), row[key] == null ? null : toY(row[key])])
    .filter(point => point[1] != null);
  const path = points
    .map(([x, y], index) => `${index ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`)
    .join('');
  createSvg('path', { class: `kurve-linje ${className}`, d: path }, svg);
  return points.length ? { name, endsAt: points.at(-1)[1] } : null;
};

const drawNames = (svg, lines, { width, margin }) => {
  const ends = lines.filter(Boolean).sort((a, b) => a.endsAt - b.endsAt);
  for (let i = 1; i < ends.length; i++)
    ends[i].endsAt = Math.max(ends[i].endsAt, ends[i - 1].endsAt + LABEL_GAP);
  for (const end of ends)
    createSvg(
      'text',
      { class: 'kurve-etiket', x: width - margin.r + 8, y: end.endsAt + 4 },
      svg,
      end.name,
    );
};

const drawDots = (svg, rows, { toX, toY }, tooltip) => {
  rows.forEach((row, index) => {
    for (const { key, className, name } of [BUN, BREAD]) {
      if (row[key] == null) continue;
      const dot = createSvg(
        'circle',
        {
          class: `kurve-punkt kurve-mark ${className}`,
          cx: toX(index),
          cy: toY(row[key]),
          r: 4.5,
        },
        svg,
      );
      tooltip.bind(dot, [row.period, `${name}: ${formatNumber(row[key], 1)}`]);
    }
  });
};

const draw = (host, width, rows, tooltip, hasBread) => {
  const chart = layout(width, rows, hasBread);
  const svg = createSvg('svg', { viewBox: `0 0 ${width} ${chart.height}`, role: 'group' }, host);
  svg.setAttribute(
    'aria-label',
    'Linjediagram: bollens pris og brødpriserne i Danmark, første halvår = 100',
  );
  drawGrid(svg, chart.ticks, chart.toY, chart.margin.l, width - chart.margin.r);
  drawPeriods(svg, rows, chart);
  const lines = (hasBread ? [BUN, BREAD] : [BUN]).map(series => drawLine(svg, rows, series, chart));
  drawNames(svg, lines, chart);
  drawDots(svg, rows, chart, tooltip);
};

const addLegend = (fig, host, series) => {
  const legend = addElement(fig, 'ul', 'kurve-forklaring');
  fig.insertBefore(legend, host);
  for (const { className, name } of series) {
    const item = addElement(legend, 'li');
    const key = createSvg(
      'svg',
      { viewBox: '0 0 28 10', width: 28, height: 10, 'aria-hidden': 'true' },
      item,
    );
    createSvg('path', { class: `kurve-linje ${className}`, d: 'M2 5H26' }, key);
    addElement(item, 'span', null, name);
  }
};

export const addInflationChart = ({ figure, register, tooltip }, market, cpi) => {
  const rows = inflationRows(market, cpi);
  const hasBread = rows.some(row => row.brod != null);
  const { fig, host } = figure(
    'Bolleinflation',
    hasBread
      ? 'Bollens pris mod brødpriserne i Danmark. Begge er sat til 100 i første halvår. Kilde: Bolle med Ost og Danmarks Statistik (PRIS01), serien Brød og bagværk.'
      : 'Bollens pris, sat til 100 i første halvår. Sammenligningen med brødpriserne i Danmark mangler. Kilde: Bolle med Ost.',
  );
  addLegend(fig, host, hasBread ? [BUN, BREAD] : [BUN]);
  addTable(
    fig,
    hasBread
      ? ['Halvår', 'Bollen (indeks)', 'Brød i Danmark (indeks)']
      : ['Halvår', 'Bollen (indeks)'],
    rows.map(row => [
      row.period,
      formatNumber(row.bolle, 1),
      ...(hasBread ? [row.brod == null ? 'mangler' : formatNumber(row.brod, 1)] : []),
    ]),
  );
  register(host, (surface, width) => draw(surface, width, rows, tooltip, hasBread));
};
