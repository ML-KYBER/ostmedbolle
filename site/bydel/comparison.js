import { make, makeSvg } from '../assets/js/core/elements.js';
import { oneDecimal } from '../assets/js/core/text.js';
import { formatPrice } from '../boersen/format.js';

export const METRICS = [
  { key: 'count', label: 'Steder', value: row => row.count, text: String, better: 1 },
  { key: 'score', label: 'Snitscore', value: row => row.score, text: oneDecimal, better: 1 },
  { key: 'price', label: 'Median pris', value: row => row.price, text: formatPrice, better: -1 },
  { key: 'visits', label: 'Besøg', value: row => row.visits, text: String, better: 1 },
  { key: 'total', label: 'Medaljer i alt', value: row => row.total, text: String, better: 1 },
  { key: 'gold', label: 'Guldmedaljer', value: row => row.tally.guld, text: String, better: 1 },
];
const SIDES = ['a', 'b'];

const textOf = (metric, value) => (value == null ? 'Ingen' : metric.text(value));

const createBar = (percent, side) => {
  const bar = makeSvg('svg', { class: 'stang', 'aria-hidden': 'true', height: '16' });
  bar.append(
    makeSvg('rect', { class: 'spor', width: '100%', height: '16', rx: '8' }),
    makeSvg('rect', {
      class: `fyld fyld-${side}`,
      x: '1',
      y: '1',
      width: `${Math.max(2, Math.round(percent * 0.97))}%`,
      height: '14',
      rx: '7',
    }),
  );
  return bar;
};

const createLegend = rows => {
  const legend = make('p', 'forklaring');
  rows.forEach((row, index) => {
    const key = make('span', 'nogle');
    key.append(make('i', `prik prik-${SIDES[index]}`), row.label);
    legend.append(key);
  });
  return legend;
};

const isAhead = (metric, value, [left, right]) => {
  if (value == null || left === right) return false;
  if (metric.better === 1) return value === (Math.max(left ?? 0, right ?? 0) || 1);
  return value === Math.min(left ?? Infinity, right ?? Infinity);
};

const createFigure = (metric, rows) => {
  const values = rows.map(row => metric.value(row));
  const top = Math.max(values[0] ?? 0, values[1] ?? 0) || 1;
  const figure = make('figure', 'maaling');
  const caption = metric.better === -1 ? `${metric.label} (lavest er bedst)` : metric.label;
  figure.append(make('figcaption', null, caption));
  rows.forEach((row, index) => {
    const value = values[index];
    const line = make('div', 'linje');
    line.append(make('span', 'linje-navn', row.label));
    line.append(createBar(value == null ? 0 : (100 * value) / top, SIDES[index]));
    const number = make('span', 'linje-tal');
    number.append(make('strong', null, textOf(metric, value)));
    if (isAhead(metric, value, values)) number.append(' ', make('em', 'foran', 'foran'));
    line.append(number);
    figure.append(line);
  });
  return figure;
};

const createDetails = rows => {
  const details = make('details', 'mod-tabel');
  details.append(make('summary', null, 'Se tallene som tabel'));
  const headRow = make('tr');
  headRow.append(make('th', null, ''), ...rows.map(row => make('th', null, row.label)));
  const head = make('thead');
  head.append(headRow);
  const body = make('tbody');
  for (const metric of METRICS) {
    const line = make('tr');
    line.append(
      make('th', null, metric.label),
      ...rows.map(row => make('td', null, textOf(metric, metric.value(row)))),
    );
    body.append(line);
  }
  const table = make('table');
  table.append(head, body);
  details.append(table);
  return details;
};

export const createComparison = rows => [
  createLegend(rows),
  ...METRICS.map(metric => createFigure(metric, rows)),
  createDetails(rows),
];
