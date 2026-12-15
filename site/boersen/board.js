import {
  ABROAD,
  REST_OF_DENMARK,
  createChange,
  createElement,
  foldText,
  formatDecimal,
  formatPrice,
  formatScore,
  placeUrl,
  sectorOf,
} from './format.js';

const COLUMNS = [
  { key: 'symbol', label: 'Symbol', text: true },
  { key: 'navn', label: 'Sted', text: true },
  { key: 'by', label: 'Sektor', text: true },
  { key: 'kurs', label: 'Kurs' },
  { key: 'folk', label: 'Folket' },
  { key: 'pris', label: 'Pris' },
  { key: 'perPoint', label: 'Kr pr. point' },
  { key: 'change', label: 'Ændring' },
];
const DISTRICT_CHIPS = 8;

const compareValues = (a, b, text) =>
  text ? a.localeCompare(b, 'da') : a === b ? 0 : a < b ? -1 : 1;

const chipSectors = sectors => {
  const districts = sectors.filter(sector => sector.region === 'kbh').slice(0, DISTRICT_CHIPS);
  const specials = [REST_OF_DENMARK, ABROAD]
    .map(name => sectors.find(sector => sector.by === name))
    .filter(Boolean);
  return [...districts, ...specials];
};

const DEFAULT_MIN_RATINGS = 5;

const showNoRatings = (cell, minimum) => {
  const text = `Færre end ${minimum} bedømmelser`;
  cell.replaceChildren('–', createElement('span', 'skjult', text));
  cell.title = text;
};

const ROW_STEPS = { ArrowDown: 1, ArrowUp: -1 };

const setTabStop = (links, stop) =>
  links.forEach(link => link.setAttribute('tabindex', link === stop ? '0' : '-1'));

const createCell = (label, className) => {
  const cell = createElement('td', className);
  cell.dataset.label = label;
  return cell;
};

const createRow = ticker => {
  const row = createElement('tr', 'raekke');
  const symbol = createCell('Symbol', 'c-symbol');
  symbol.append(createElement('b', null, ticker.symbol));
  const name = createCell('Sted', 'c-sted');
  const link = createElement('a', 'raekke-link', ticker.navn);
  link.href = placeUrl(ticker.slug);
  name.append(link);
  const kurs = createCell('Kurs', 'c-kurs');
  kurs.append(createElement('strong', null, formatScore(ticker.kurs)));
  const folk = createCell('Folket', 'c-folk');
  showNoRatings(folk, DEFAULT_MIN_RATINGS);
  const change = createCell('Ændring', 'c-aendring');
  change.append(createChange(ticker.change));
  row.append(
    symbol,
    name,
    createCell('Sektor', 'c-sektor'),
    kurs,
    folk,
    createCell('Pris', 'c-pris'),
    createCell('Kr pr. point', 'c-point'),
    change,
  );
  row.children[2].textContent = ticker.by;
  row.children[5].textContent = formatPrice(ticker.pris);
  row.children[6].textContent = `${formatDecimal(ticker.valueRatio)} kr.`;
  return row;
};

const createChips = (sectors, onPick) => {
  const group = createElement('div', 'chips');
  group.setAttribute('role', 'group');
  group.setAttribute('aria-label', 'Vælg sektor');
  const chips = new Map();
  const add = (key, label, count) => {
    const chip = createElement('button', 'chip', label);
    chip.type = 'button';
    chip.setAttribute('aria-pressed', 'false');
    if (count != null) chip.append(' ', createElement('small', null, String(count)));
    chip.addEventListener('click', () => onPick(key));
    chips.set(key, chip);
    group.append(chip);
  };
  add(null, 'Alle', null);
  for (const sector of chipSectors(sectors)) add(sector.by, sector.by, sector.count);
  return { group, chips };
};

export function createBoard(host, tickers, sectors) {
  const state = { key: 'kurs', descending: true, query: '', sector: null };
  const folk = new Map();
  const rows = new Map(tickers.map(ticker => [ticker.slug, createRow(ticker)]));
  const sortValue = (ticker, key) =>
    key === 'folk'
      ? (folk.get(ticker.slug)?.score ?? null)
      : key === 'perPoint'
        ? ticker.valueRatio
        : ticker[key];

  const search = createElement('input', 'soeg');
  Object.assign(search, { type: 'search', placeholder: 'Søg sted, symbol, bydel' });
  search.setAttribute('aria-label', 'Søg i børsen');
  search.autocomplete = 'off';
  const count = createElement('p', 'antal');
  count.setAttribute('aria-live', 'polite');
  const empty = createElement('p', 'tom', 'Ingen steder passer til den søgning.');
  empty.hidden = true;
  const { group, chips } = createChips(sectors, key => {
    state.sector = key;
    render();
  });

  const head = createElement('tr');
  const headers = new Map();
  for (const column of COLUMNS) {
    const th = createElement('th');
    th.scope = 'col';
    th.dataset.key = column.key;
    const button = createElement('button', 'sort', column.label);
    button.type = 'button';
    button.append(createElement('span', 'sort-pil'));
    button.addEventListener('click', () => {
      if (state.key === column.key) state.descending = !state.descending;
      else Object.assign(state, { key: column.key, descending: !column.text });
      render();
    });
    th.append(button);
    headers.set(column.key, th);
    head.append(th);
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
  const scroll = createElement('div', 'tavle-ramme');
  scroll.append(table);
  scroll.tabIndex = 0;
  scroll.classList.add('rulle');
  scroll.setAttribute('role', 'region');
  scroll.setAttribute('aria-label', 'Kurstavlen, rul for at se flere steder');

  let tabStop = null;
  const rowLinks = () => [...body.querySelectorAll('.raekke-link')];

  const matches = ticker => {
    if (state.sector && sectorOf(ticker) !== state.sector) return false;
    if (!state.query) return true;
    return foldText(`${ticker.navn} ${ticker.symbol} ${ticker.by}`).includes(state.query);
  };

  function render() {
    const text = COLUMNS.find(column => column.key === state.key).text,
      direction = state.descending ? -1 : 1;
    const shown = tickers.filter(matches).sort((a, b) => {
      const left = sortValue(a, state.key),
        right = sortValue(b, state.key);
      if (left == null || right == null) return (left == null) - (right == null);
      return direction * compareValues(left, right, text) || a.navn.localeCompare(b.navn, 'da');
    });
    body.replaceChildren(...shown.map(ticker => rows.get(ticker.slug)));
    const links = rowLinks();
    tabStop = links.includes(tabStop) ? tabStop : (links[0] ?? null);
    setTabStop(links, tabStop);
    for (const [key, th] of headers) {
      if (key === state.key)
        th.setAttribute('aria-sort', state.descending ? 'descending' : 'ascending');
      else th.removeAttribute('aria-sort');
    }
    for (const [key, chip] of chips)
      chip.setAttribute('aria-pressed', String(key === state.sector));
    count.textContent = `${shown.length} af ${tickers.length} steder`;
    empty.hidden = shown.length > 0;
    scroll.hidden = shown.length === 0;
  }

  body.addEventListener('focusin', event => {
    const link = event.target.closest('.raekke-link');
    if (!link) return;
    tabStop = link;
    setTabStop(rowLinks(), link);
  });
  body.addEventListener('keydown', event => {
    const links = rowLinks(),
      index = links.indexOf(event.target.closest('.raekke-link'));
    if (index < 0) return;
    const target =
      event.key === 'Home'
        ? links[0]
        : event.key === 'End'
          ? links.at(-1)
          : links[index + (ROW_STEPS[event.key] ?? 0)];
    if (!target || target === links[index]) return;
    event.preventDefault();
    target.focus();
  });
  body.addEventListener('click', event => {
    if (event.target.closest('a') || event.metaKey || event.ctrlKey || event.shiftKey) return;
    if (getSelection().toString()) return;
    event.target.closest('tr')?.querySelector('.raekke-link')?.click();
  });
  search.addEventListener('input', () => {
    state.query = foldText(search.value.trim());
    render();
  });
  const tools = createElement('div', 'vaerktoej');
  tools.append(search, count);
  const noteText = minimum =>
    `– betyder færre end ${minimum} bedømmelser fra folket. »nyt« betyder, at der ikke er en tidligere score at sammenligne med.`;
  const folkNote = createElement('p', 'folk-note', noteText(DEFAULT_MIN_RATINGS));
  host.append(tools, group, folkNote, scroll, empty);
  render();

  return {
    setFolk(entries) {
      const minimum = entries.min ?? DEFAULT_MIN_RATINGS;
      folkNote.textContent = noteText(minimum);
      for (const ticker of tickers) {
        const entry = entries.get(ticker.slug),
          cell = rows.get(ticker.slug).querySelector('.c-folk');
        folk.set(ticker.slug, entry ?? null);
        cell.replaceChildren();
        cell.removeAttribute('title');
        if (entry?.score == null) {
          showNoRatings(cell, minimum);
          continue;
        }
        cell.append(
          formatScore(entry.score),
          ' ',
          createElement('small', null, `(${entry.count})`),
        );
      }
      render();
    },
  };
}
