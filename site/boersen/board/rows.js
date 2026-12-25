import { createChange, createElement } from '../dom.js';
import { DEFAULT_MIN_RATINGS } from '../visitor-ratings.js';
import { formatDecimal, formatPrice, formatScore, placeUrl } from '../format.js';

const showNoRatings = (cell, minimum) => {
  const text = `Færre end ${minimum} bedømmelser`;
  cell.replaceChildren('–', createElement('span', 'skjult', text));
  cell.title = text;
};

export const showRating = (cell, entry, minimum) => {
  cell.replaceChildren();
  cell.removeAttribute('title');
  if (entry?.score == null) {
    showNoRatings(cell, minimum);
    return;
  }
  cell.append(formatScore(entry.score), ' ', createElement('small', null, `(${entry.count})`));
};

const createCell = (label, className, text) => {
  const cell = createElement('td', className, text);
  cell.dataset.label = label;
  return cell;
};

export const createRow = ticker => {
  const row = createElement('tr', 'raekke');
  const symbol = createCell('Symbol', 'c-symbol');
  symbol.append(createElement('b', null, ticker.symbol));
  const name = createCell('Sted', 'c-sted');
  const link = createElement('a', 'raekke-link', ticker.navn);
  link.href = placeUrl(ticker.slug);
  name.append(link);
  const score = createCell('Kurs', 'c-kurs');
  score.append(createElement('strong', null, formatScore(ticker.kurs)));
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
    createCell('Kr pr. point', 'c-point', `${formatDecimal(ticker.valueRatio)} kr.`),
    change,
  );
  return row;
};
