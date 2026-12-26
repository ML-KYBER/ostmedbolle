import { make } from '../assets/js/core/elements.js';
import { oneDecimal } from '../assets/js/core/text.js';
import { DEFAULT_MIN_RATINGS } from './visitor-ratings.js';
import { changeLabel, placeUrl } from './format.js';

const SHOWN = 5;

const createDeal = (ticker, note, direction) => {
  const item = make('li', 'handel-post');
  const link = make('a', 'handel-link');
  link.href = placeUrl(ticker.slug);
  link.append(
    make('b', null, ticker.symbol),
    make('span', 'handel-navn', ticker.navn),
    make('span', `aendring ${direction}`, note),
  );
  item.append(link);
  return item;
};

const createColumn = (title, intro, items, emptyText) => {
  const column = make('div', 'handel-kolonne');
  column.append(make('h3', null, title), make('p', 'handel-intro', intro));
  if (!items.length) {
    column.append(make('p', 'tom', emptyText));
    return column;
  }
  const list = make('ol', 'handel-liste');
  list.append(...items);
  column.append(list);
  return column;
};

const dealsFor = (tickers, direction) =>
  tickers.map(ticker =>
    createDeal(ticker, `${changeLabel(ticker.change)} til ${oneDecimal(ticker.kurs)}`, direction),
  );

export function renderDeals(host, market) {
  host.replaceChildren(
    createColumn(
      'Op',
      'Størst stigning mellem to besøg.',
      dealsFor(market.winners, 'op'),
      'Ingen handler endnu.',
    ),
    createColumn(
      'Ned',
      'Størst fald mellem to besøg.',
      dealsFor(market.losers, 'ned'),
      'Ingen handler endnu. Intet sted er faldet mellem to besøg.',
    ),
  );
}

export function renderVisitorDeals(host, tickers, entries) {
  const minimum = entries.min ?? DEFAULT_MIN_RATINGS;
  const gaps = tickers
    .map(ticker => ({ ticker, entry: entries.get(ticker.slug) }))
    .filter(({ entry }) => entry && entry.score != null && entry.count >= minimum)
    .map(({ ticker, entry }) => ({ ticker, entry, gap: entry.score - ticker.kurs }));
  const describe = ({ ticker, entry, gap }) =>
    createDeal(
      ticker,
      `Folket ${oneDecimal(entry.score)}, BMO ${oneDecimal(ticker.kurs)} (${gap > 0 ? '▲' : '▼'} ${oneDecimal(Math.abs(gap))})`,
      gap > 0 ? 'op' : 'ned',
    );
  const above = gaps
    .filter(item => item.gap > 0)
    .sort((a, b) => b.gap - a.gap)
    .slice(0, SHOWN);
  const below = gaps
    .filter(item => item.gap < 0)
    .sort((a, b) => a.gap - b.gap)
    .slice(0, SHOWN);
  const emptyText = `Ingen handler endnu. Folket skal have bedømt stedet mindst ${minimum} gange.`;
  host.replaceChildren(
    createColumn(
      'Folket handler op',
      'Folket giver mere end Bolle med Ost.',
      above.map(describe),
      emptyText,
    ),
    createColumn(
      'Folket handler ned',
      'Folket giver mindre end Bolle med Ost.',
      below.map(describe),
      emptyText,
    ),
  );
}
