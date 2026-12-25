import { createElement, createSvg } from './dom.js';
import { formatKr, formatKurs } from './format.js';

export const METRICS = [
  { key: 'count', label: 'Steder', value: row => row.count, text: String, better: 1 },
  { key: 'score', label: 'Snitscore', value: row => row.score, text: formatKurs, better: 1 },
  { key: 'price', label: 'Median pris', value: row => row.price, text: formatKr, better: -1 },
  { key: 'visits', label: 'Besøg', value: row => row.visits, text: String, better: 1 },
  { key: 'total', label: 'Medaljer i alt', value: row => row.total, text: String, better: 1 },
  { key: 'gold', label: 'Guldmedaljer', value: row => row.tally.guld, text: String, better: 1 },
];
const SIDES = ['a', 'b'];

const textOf = (metric, value) => (value == null ? 'Ingen' : metric.text(value));

const createBar = (percent, side) => {
  const bar = createSvg('svg', { class: 'stang', 'aria-hidden': 'true', height: '16' });
  bar.append(
    createSvg('rect', { class: 'spor', width: '100%', height: '16', rx: '8' }),
    createSvg('rect', {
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
  const legend = createElement('p', 'forklaring');
  rows.forEach((row, index) => {
    const key = createElement('span', 'nogle');
    key.append(createElement('i', `prik prik-${SIDES[index]}`), row.label);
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
  const figure = createElement('figure', 'maaling');
  const caption = metric.better === -1 ? `${metric.label} (lavest er bedst)` : metric.label;
  figure.append(createElement('figcaption', null, caption));
  rows.forEach((row, index) => {
    const value = values[index];
    const line = createElement('div', 'linje');
    line.append(createElement('span', 'linje-navn', row.label));
    line.append(createBar(value == null ? 0 : (100 * value) / top, SIDES[index]));
    const number = createElement('span', 'linje-tal');
    number.append(createElement('strong', null, textOf(metric, value)));
    if (isAhead(metric, value, values)) number.append(' ', createElement('em', 'foran', 'foran'));
    line.append(number);
    figure.append(line);
  });
  return figure;
};

const createDetails = rows => {
  const details = createElement('details', 'mod-tabel');
  details.append(createElement('summary', null, 'Se tallene som tabel'));
  const headRow = createElement('tr');
  headRow.append(
    createElement('th', null, ''),
    ...rows.map(row => createElement('th', null, row.label)),
  );
  const head = createElement('thead');
  head.append(headRow);
  const body = createElement('tbody');
  for (const metric of METRICS) {
    const line = createElement('tr');
    line.append(
      createElement('th', null, metric.label),
      ...rows.map(row => createElement('td', null, textOf(metric, metric.value(row)))),
    );
    body.append(line);
  }
  const table = createElement('table');
  table.append(head, body);
  details.append(table);
  return details;
};

export const createComparison = rows => [
  createLegend(rows),
  ...METRICS.map(metric => createFigure(metric, rows)),
  createDetails(rows),
];
