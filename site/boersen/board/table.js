import { createElement } from '../dom.js';
import { COLUMNS } from './sort.js';

const createHeader = (column, onSort) => {
  const header = createElement('th');
  header.scope = 'col';
  header.dataset.key = column.key;
  const button = createElement('button', 'sort', column.label);
  button.type = 'button';
  button.append(createElement('span', 'sort-pil'));
  button.addEventListener('click', () => onSort(column));
  header.append(button);
  return header;
};

export const createTable = onSort => {
  const head = createElement('tr');
  const headers = new Map();
  for (const column of COLUMNS) {
    const header = createHeader(column, onSort);
    headers.set(column.key, header);
    head.append(header);
  }
  const caption = createElement(
    'caption',
    'skjult',
    'Alle steder på børsen. Pil op og ned flytter mellem stederne.',
  );
  const body = createElement('tbody');
  const table = createElement('table', 'tavle');
  table.append(caption, createElement('thead'), body);
  table.tHead.append(head);
  const frame = createElement('div', 'tavle-ramme');
  frame.append(table);
  frame.tabIndex = 0;
  frame.classList.add('rulle');
  frame.setAttribute('role', 'region');
  frame.setAttribute('aria-label', 'Kurstavlen, rul for at se flere steder');
  return { frame, body, headers };
};

export const markSorted = (headers, { key, descending }) => {
  for (const [name, header] of headers) {
    if (name === key) header.setAttribute('aria-sort', descending ? 'descending' : 'ascending');
    else header.removeAttribute('aria-sort');
  }
};
