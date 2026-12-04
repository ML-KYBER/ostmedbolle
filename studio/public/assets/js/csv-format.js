export const CSV = { separator: ',', decimal: '.', byteOrderMark: false };

const NUMBER_COLUMNS = new Set([
  'Bolle',
  'Smør',
  'Ost',
  'Kaffe',
  'Sødt',
  'BMO_Score',
  'KIT_Score',
  'Pris_BMO',
  'Pris_kit',
]);

function parse(text) {
  const rows = [];
  let row = [];
  let cell = '';
  let quoted = false;
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    if (quoted) {
      if (char !== '"') cell += char;
      else if (text[index + 1] === '"') {
        cell += '"';
        index += 1;
      } else quoted = false;
    } else if (char === '"') quoted = true;
    else if (char === ',') {
      row.push(cell);
      cell = '';
    } else if (char === '\n') {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else cell += char;
  }
  if (cell !== '' || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }
  return rows;
}

function quote(cell, separator) {
  return /["\r\n]/.test(cell) || cell.includes(separator)
    ? `"${cell.replaceAll('"', '""')}"`
    : cell;
}

export function formatCsv(text, options = CSV) {
  const rows = parse(text);
  const plain = options.separator === ',' && options.decimal === '.' && !options.byteOrderMark;
  if (plain) return { text, rows };
  const numeric = rows[0].map(name => NUMBER_COLUMNS.has(name));
  const lines = rows.map((row, index) =>
    row
      .map((cell, column) => {
        const value = index > 0 && numeric[column] ? cell.replace('.', options.decimal) : cell;
        return quote(value, options.separator);
      })
      .join(options.separator),
  );
  const body = `${lines.join('\n')}\n`;
  return { text: options.byteOrderMark ? `\ufeff${body}` : body, rows };
}
