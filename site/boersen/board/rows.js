import { make } from '../../assets/js/core/elements.js';
import { oneDecimal } from '../../assets/js/core/text.js';
import { createChange } from '../dom.js';
import { DEFAULT_MIN_RATINGS } from '../visitor-ratings.js';
import { formatPrice, placeUrl } from '../format.js';

const showNoRatings = (cell, minimum) => {
  const text = `Færre end ${minimum} bedømmelser`;
  cell.replaceChildren('–', make('span', 'skjult', text));
  cell.title = text;
};

export const showRating = (cell, entry, minimum) => {
  cell.replaceChildren();
  cell.removeAttribute('title');
  if (entry?.score == null) {
    showNoRatings(cell, minimum);
    return;
  }
  cell.append(oneDecimal(entry.score), ' ', make('small', null, `(${entry.count})`));
};

const createCell = (label, className, text) => {
  const cell = make('td', className, text);
  cell.dataset.label = label;
  return cell;
};

const perPointText = ratio => (ratio == null ? 'ingen' : `${oneDecimal(ratio)} kr.`);

export const createRow = ticker => {
  const row = make('tr', 'raekke');
  const symbol = createCell('Symbol', 'c-symbol');
  symbol.append(make('b', null, ticker.symbol));
  const name = createCell('Sted', 'c-sted');
  const link = make('a', 'raekke-link', ticker.navn);
  link.href = placeUrl(ticker.slug);
  name.append(link);
  const score = createCell('Kurs', 'c-kurs');
  score.append(make('strong', null, oneDecimal(ticker.kurs)));
  const folk = createCell('Folket', 'c-folk');
  showNoRatings(folk, DEFAULT_MIN_RATINGS);
  const change = createCell('Ændring', 'c-aendring');
  change.append(createChange(ticker.change));
  row.append(
    symbol,
    name,
    createCell('Sektor', 'c-sektor', ticker.by),
    score,
    folk,
    createCell('Pris', 'c-pris', formatPrice(ticker.pris)),
    createCell('Kr pr. point', 'c-point', perPointText(ticker.valueRatio)),
    change,
  );
  return row;
};
