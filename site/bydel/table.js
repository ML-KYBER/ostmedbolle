import { SORT_KEYS, sortRows } from './standings.js';
import { createFlag } from './flag.js';
import { formatKr, formatKurs } from './format.js';
import { createElement, createMedal, createPlaceLink, createTally } from './medals-view.js';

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
  const td = createElement('td', className);
  td.dataset.label = label;
  td.append(child);
  return td;
};

const text = value => document.createTextNode(value);

const createNameCell = (row, onOpen) => {
  const button = createElement('button', 'bydel-knap');
  button.type = 'button';
  button.setAttribute('aria-haspopup', 'dialog');
  button.append(createFlag(row.name), createElement('span', 'bydel-navn', row.label));
  button.addEventListener('click', event => {
    event.stopPropagation();
    onOpen(row, button, event.detail === 0);
  });
  const td = createElement('td', 'c-bydel');
  td.append(button);
  return td;
};

const createRow = (row, onOpen) => {
  const tr = createElement('tr', 'raekke');
  tr.dataset.bydel = row.name;
  tr.append(
    createNameCell(row, onOpen),
    cell('c-steder', 'Steder', text(String(row.count))),
    cell('c-score', 'Snitscore', text(row.score == null ? 'Ingen' : formatKurs(row.score))),
    cell('c-pris', 'Median pris', text(row.price == null ? 'Ingen' : formatKr(row.price))),
    cell(
      'c-bedste',
      'Bedste sted',
      row.best ? createPlaceLink(row.best, formatKurs(row.best.score)) : text('Ingen'),
    ),
    cell(
      'c-billig',
      'Billigste gode sted',
      row.cheapestGood
        ? createPlaceLink(
            row.cheapestGood,
            `${formatKr(row.cheapestGood.pris)}, score ${formatKurs(row.cheapestGood.score)}`,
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

export function createTable(host, sortHost, rows, onOpen) {
  const state = { key: 'total', direction: SORT_KEYS.total.direction };
  const table = createElement('table', 'tavle');
  const head = createElement('tr');
  const thead = createElement('thead');
  const tbody = createElement('tbody');
  table.append(thead, tbody);
  const group = createElement('tr', 'gruppe');
  for (let i = 0; i < 6; i++) group.append(createElement('td'));
  const medalGroup = createElement('th', null, 'Medaljer');
  medalGroup.colSpan = 4;
  group.append(medalGroup);
  thead.append(group, head);
  const headers = new Map();
  for (const [key, className] of COLUMNS) {
    const th = createElement('th', className);
    th.scope = 'col';
    const button = createElement('button', 'sort');
    button.type = 'button';
    button.dataset.key = key;
    button.append(
      createElement('span', null, HEAD_TEXT[key] ?? SORT_KEYS[key].text),
      createElement('span', 'sort-pil'),
    );
    button.addEventListener('click', () =>
      sortBy(key, state.key === key ? -state.direction : SORT_KEYS[key].direction),
    );
    th.append(button);
    head.append(th);
    headers.set(key, th);
  }
  const chips = new Map();
  for (const [key] of COLUMNS) {
    const chip = createElement('button', 'chip');
    chip.type = 'button';
    chip.dataset.key = key;
    chip.append(
      createElement('span', null, SORT_KEYS[key].text),
      createElement('span', 'sort-pil'),
    );
    chip.addEventListener('click', () =>
      sortBy(key, state.key === key ? -state.direction : SORT_KEYS[key].direction),
    );
    chips.set(key, chip);
  }
  sortHost.append(...chips.values());

  function sortBy(key, direction) {
    state.key = key;
    state.direction = direction;
    for (const [name, th] of headers) {
      if (name === key) th.setAttribute('aria-sort', direction === 1 ? 'ascending' : 'descending');
      else th.removeAttribute('aria-sort');
    }
    for (const [name, chip] of chips) {
      chip.setAttribute('aria-pressed', String(name === key));
      if (name === key) chip.dataset.direction = direction === 1 ? 'ascending' : 'descending';
      else delete chip.dataset.direction;
    }
    tbody.replaceChildren(...sortRows(rows, key, direction).map(row => createRow(row, onOpen)));
  }

  host.replaceChildren(table);
  sortBy(state.key, state.direction);
  return { sortBy };
}
