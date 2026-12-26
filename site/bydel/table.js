import { make } from '../assets/js/core/elements.js';
import { oneDecimal } from '../assets/js/core/text.js';
import { SORT_KEYS, sortRows } from './standings.js';
import { createFlag } from './flag.js';
import { formatPrice } from '../boersen/format.js';
import { createMedal, createPlaceLink, createTally } from './medals-view.js';

const COLUMNS = [
  ['name', 'c-bydel'],
  ['count', 'c-steder'],
  ['score', 'c-score'],
  ['price', 'c-pris'],
  ['best', 'c-bedste'],
  ['cheap', 'c-billig'],
  ['medalScore', 'c-m-score'],
  ['medalPrice', 'c-m-pris'],
  ['medalCount', 'c-m-antal'],
  ['total', 'c-total'],
];

const HEAD_TEXT = { medalScore: 'Score', medalPrice: 'Pris', medalCount: 'Antal', total: 'I alt' };

const cell = (className, label, child) => {
  const td = make('td', className);
  td.dataset.label = label;
  td.append(child);
  return td;
};

const text = value => document.createTextNode(value);

const createNameCell = (row, onOpen) => {
  const button = make('button', 'bydel-knap');
  button.type = 'button';
  button.setAttribute('aria-haspopup', 'dialog');
  button.append(createFlag(row.name), make('span', 'bydel-navn', row.label));
  button.addEventListener('click', event => {
    event.stopPropagation();
    onOpen(row, button, event.detail === 0);
  });
  const td = make('td', 'c-bydel');
  td.append(button);
  return td;
};

const createRow = (row, onOpen) => {
  const tr = make('tr', 'raekke');
  tr.dataset.bydel = row.name;
  tr.append(
    createNameCell(row, onOpen),
    cell('c-steder', 'Steder', text(String(row.count))),
    cell('c-score', 'Snitscore', text(row.score == null ? 'Ingen' : oneDecimal(row.score))),
    cell('c-pris', 'Median pris', text(row.price == null ? 'Ingen' : formatPrice(row.price))),
    cell(
      'c-bedste',
      'Bedste sted',
      row.best ? createPlaceLink(row.best, oneDecimal(row.best.score)) : text('Ingen'),
    ),
    cell(
      'c-billig',
      'Billigste gode sted',
      row.cheapestGood
        ? createPlaceLink(
            row.cheapestGood,
            `${formatPrice(row.cheapestGood.pris)}, score ${oneDecimal(row.cheapestGood.score)}`,
          )
        : text('Ingen'),
    ),
    cell('c-m-score', 'Score', createMedal(row.medals.score)),
    cell('c-m-pris', 'Pris', createMedal(row.medals.price)),
    cell('c-m-antal', 'Antal', createMedal(row.medals.count)),
    cell('c-total', 'Medaljer i alt', createTally(row)),
  );
  tr.addEventListener('click', event => {
    if (event.target.closest('a')) return;
    onOpen(row, tr.querySelector('.bydel-knap'), event.detail === 0);
  });
  return tr;
};

const createSortButton = (className, label, key, onSort) => {
  const button = make('button', className);
  button.type = 'button';
  button.dataset.key = key;
  button.append(make('span', null, label), make('span', 'sort-pil'));
  button.addEventListener('click', () => onSort(key));
  return button;
};

// The medal columns share one heading above them.
const createHead = onSort => {
  const group = make('tr', 'gruppe');
  for (let i = 0; i < 6; i++) group.append(make('td'));
  const medals = make('th', null, 'Medaljer');
  medals.colSpan = 4;
  group.append(medals);
  const row = make('tr');
  const headers = new Map();
  for (const [key, className] of COLUMNS) {
    const header = make('th', className);
    header.scope = 'col';
    header.append(createSortButton('sort', HEAD_TEXT[key] ?? SORT_KEYS[key].text, key, onSort));
    row.append(header);
    headers.set(key, header);
  }
  const head = make('thead');
  head.append(group, row);
  return { head, headers };
};

const markHeaders = (headers, key, order) => {
  for (const [name, header] of headers) {
    if (name === key) header.setAttribute('aria-sort', order);
    else header.removeAttribute('aria-sort');
  }
};

const markChips = (chips, key, order) => {
  for (const [name, chip] of chips) {
    chip.setAttribute('aria-pressed', String(name === key));
    if (name === key) chip.dataset.direction = order;
    else delete chip.dataset.direction;
  }
};

export function createTable(host, sortHost, rows, onOpen) {
  const state = { key: 'total', direction: SORT_KEYS.total.direction };
  const toggle = key =>
    sortBy(key, state.key === key ? -state.direction : SORT_KEYS[key].direction);
  const { head, headers } = createHead(toggle);
  const body = make('tbody');
  const table = make('table', 'tavle');
  table.append(head, body);
  const chips = new Map(
    COLUMNS.map(([key]) => [key, createSortButton('chip', SORT_KEYS[key].text, key, toggle)]),
  );
  sortHost.append(...chips.values());

  function sortBy(key, direction) {
    state.key = key;
    state.direction = direction;
    const order = direction === 1 ? 'ascending' : 'descending';
    markHeaders(headers, key, order);
    markChips(chips, key, order);
    body.replaceChildren(...sortRows(rows, key, direction).map(row => createRow(row, onOpen)));
  }

  host.replaceChildren(table);
  sortBy(state.key, state.direction);
}
