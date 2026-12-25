import { createChips, createSearch, noteText } from './board/controls.js';
import { createRowKeys } from './board/keys.js';
import { createRow, showRating } from './board/rows.js';
import { sortTickers } from './board/sort.js';
import { createTable, markSorted } from './board/table.js';
import { createElement } from './dom.js';
import { DEFAULT_MIN_RATINGS } from './visitor-ratings.js';
import { foldText } from './format.js';
import { sectorOf } from './market.js';

const matches = (ticker, { sector, query }) => {
  if (sector && sectorOf(ticker) !== sector) return false;
  if (!query) return true;
  return foldText(`${ticker.navn} ${ticker.symbol} ${ticker.by}`).includes(query);
};

export function createBoard(host, tickers, sectors) {
  const state = { key: 'kurs', descending: true, query: '', sector: null };
  const ratings = new Map();
  const rows = new Map(tickers.map(ticker => [ticker.slug, createRow(ticker)]));

  const search = createSearch();
  const count = createElement('p', 'antal');
  count.setAttribute('aria-live', 'polite');
  const empty = createElement('p', 'tom', 'Ingen steder passer til den søgning.');
  empty.hidden = true;
  const { group, chips } = createChips(sectors, key => {
    state.sector = key;
    render();
  });
  const { frame, body, headers } = createTable(column => {
    if (state.key === column.key) state.descending = !state.descending;
    else Object.assign(state, { key: column.key, descending: !column.text });
    render();
  });
  const keepTabStop = createRowKeys(body);

  function render() {
    const shown = sortTickers(
      tickers.filter(ticker => matches(ticker, state)),
      state,
      ratings,
    );
    body.replaceChildren(...shown.map(ticker => rows.get(ticker.slug)));
    keepTabStop();
    markSorted(headers, state);
    for (const [key, chip] of chips)
      chip.setAttribute('aria-pressed', String(key === state.sector));
    count.textContent = `${shown.length} af ${tickers.length} steder`;
    empty.hidden = shown.length > 0;
    frame.hidden = shown.length === 0;
  }

  search.addEventListener('input', () => {
    state.query = foldText(search.value.trim());
    render();
  });
  const tools = createElement('div', 'vaerktoej');
  tools.append(search, count);
  const note = createElement('p', 'folk-note', noteText(DEFAULT_MIN_RATINGS));
  host.append(tools, group, note, frame, empty);
  render();

  return {
    setRatings(entries) {
      const minimum = entries.min ?? DEFAULT_MIN_RATINGS;
      note.textContent = noteText(minimum);
      for (const ticker of tickers) {
        const entry = entries.get(ticker.slug);
        ratings.set(ticker.slug, entry ?? null);
        showRating(rows.get(ticker.slug).querySelector('.c-folk'), entry, minimum);
      }
      render();
    },
  };
}
