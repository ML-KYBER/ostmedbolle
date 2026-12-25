export const COLUMNS = [
  { key: 'symbol', label: 'Symbol', text: true },
  { key: 'navn', label: 'Sted', text: true },
  { key: 'by', label: 'Sektor', text: true },
  { key: 'kurs', label: 'Kurs' },
  { key: 'folk', label: 'Folket' },
  { key: 'pris', label: 'Pris' },
  { key: 'perPoint', label: 'Kr pr. point' },
  { key: 'change', label: 'Ændring' },
];

const valueOf = (ticker, key, ratings) => {
  if (key === 'folk') return ratings.get(ticker.slug)?.score ?? null;
  if (key === 'perPoint') return ticker.valueRatio;
  return ticker[key];
};

const compareValues = (a, b, text) => {
  if (text) return a.localeCompare(b, 'da');
  if (a === b) return 0;
  return a < b ? -1 : 1;
};

// Places without a value stay at the bottom, whichever way the column is sorted.
export const sortTickers = (tickers, { key, descending }, ratings) => {
  const { text } = COLUMNS.find(column => column.key === key);
  const direction = descending ? -1 : 1;
  return [...tickers].sort((a, b) => {
    const left = valueOf(a, key, ratings);
    const right = valueOf(b, key, ratings);
    if (left == null || right == null) return (left == null) - (right == null);
    return direction * compareValues(left, right, text) || a.navn.localeCompare(b.navn, 'da');
  });
};
