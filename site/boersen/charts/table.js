import { addElement } from '../dom.js';

export const addTable = (parent, headers, rows) => {
  const details = addElement(parent, 'details', 'kurve-tabel');
  addElement(details, 'summary', null, 'Som tabel');
  const table = addElement(details, 'table');
  const headRow = addElement(addElement(table, 'thead'), 'tr');
  for (const header of headers) addElement(headRow, 'th', null, header).scope = 'col';
  const body = addElement(table, 'tbody');
  for (const row of rows) {
    const line = addElement(body, 'tr');
    row.forEach(cell => addElement(line, 'td', null, cell));
  }
};
