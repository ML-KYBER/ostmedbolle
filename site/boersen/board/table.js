import { make } from '../../assets/js/core/elements.js';
import { COLUMNS } from './sort.js';

const createHeader = (column, onSort) => {
  const header = make('th');
  header.scope = 'col';
  header.dataset.key = column.key;
  const button = make('button', 'sort', column.label);
  button.type = 'button';
  button.append(make('span', 'sort-pil'));
  button.addEventListener('click', () => onSort(column));
  header.append(button);
  return header;
};

export const createTable = onSort => {
  const head = make('tr');
  const headers = new Map();
  for (const column of COLUMNS) {
    const header = createHeader(column, onSort);
    headers.set(column.key, header);
    head.append(header);
  }
  const caption = make(
    'caption',
    'skjult',
    'Alle steder på børsen. Pil op og ned flytter mellem stederne.',
  );
  const body = make('tbody');
  const table = make('table', 'tavle');
  table.append(caption, make('thead'), body);
  table.tHead.append(head);
  const frame = make('div', 'tavle-ramme');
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
