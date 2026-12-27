import { byId, make } from '../assets/js/core/elements.js';
import { kr, kroner, decimal, whole } from './format.js';
import { maanederPrAar } from './data.js';

const COLUMNS = [
  'År',
  'Besøg',
  'Typisk pris',
  '95\u00a0%',
  'Billigst',
  'Dyrest',
  'Hele kittet (besøg)',
  'Bolleindekset',
  '95\u00a0%',
  'Realt indeks',
  '95\u00a0%',
  'Alle priser, indeks',
];

const interval = value => (value ? `${kroner(value.lower)} til ${kr(value.upper)}` : 'for få');

const rangeText = (effect, isBase) => {
  if (isBase) return 'basis';
  if (effect.bootstrap)
    return `${whole(100 * effect.bootstrap.lower)} til ${whole(100 * effect.bootstrap.upper)}`;
  return '';
};

const indexCells = (effect, isBase) => [whole(100 * effect.ratio), rangeText(effect, isBase)];

const cell = (text, rows = 1) => {
  const node = make('td', null, text);
  if (rows > 1) node.rowSpan = rows;
  return node;
};

const yearIndexText = ({ year, cpi }) => {
  if (cpi == null) return 'intet\u00a0tal';
  const months = maanederPrAar[year];
  return `${decimal(cpi)}${months < 12 ? ` (${months} mdr.)` : ''}`;
};

export const renderTable = (facts, models) => {
  const head = make('tr');
  for (const text of COLUMNS) head.append(make('th', null, text));
  const body = make('tbody');
  for (const year of facts.years) {
    const row = make('tr');
    const period = facts.periods.findIndex(p => p.years[0] === year.year);
    for (const text of [
      String(year.year),
      String(year.n),
      kr(year.median),
      interval(year.interval),
      kr(year.min),
      kr(year.max),
      year.kit != null ? `${kr(year.kit)} (${year.kitN})` : '',
    ])
      row.append(cell(text));
    if (period >= 0) {
      const { years } = facts.periods[period];
      const rows = years.length;
      for (const model of [models.index, models.real]) {
        const [value, range] = indexCells(model.periods[period], period === 0);
        row.append(
          cell(rows > 1 ? `${value} (${years[0]} til ${years.at(-1)})` : value, rows),
          cell(range, rows),
        );
      }
    }
    row.append(cell(yearIndexText(year)));
    body.append(row);
  }
  const total = make('tr');
  for (const text of [
    'Alle år',
    String(facts.n),
    kr(facts.typical),
    interval(facts.interval),
    kr(Math.min(...facts.prices)),
    kr(Math.max(...facts.prices)),
    '',
    '',
    '',
    '',
    '',
    '',
  ])
    total.append(cell(text));
  body.append(total);
  const thead = make('thead');
  thead.append(head);
  byId('tabel').replaceChildren(thead, body);
};
