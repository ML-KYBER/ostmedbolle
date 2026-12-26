import { make, makeSvg, makeSymbol } from '../core/elements.js';

const pin = () => {
  const svg = makeSvg('svg', { viewBox: '0 0 24 24', class: 'by-pin' });
  svg.append(
    makeSvg('path', { d: 'M12 21.5s-6.5-5.9-6.5-11a6.5 6.5 0 0 1 13 0c0 5.1-6.5 11-6.5 11z' }),
    makeSvg('circle', { cx: 12, cy: 10.5, r: 2.2 }),
  );
  return svg;
};

const createButton = className => {
  const button = make('button', className);
  button.type = 'button';
  return button;
};

const createChip = sprite => {
  const chip = createButton('by-chip');
  chip.setAttribute('aria-expanded', 'false');
  chip.setAttribute('aria-controls', 'by-kort');
  const places = make('span', 'by-steder');
  const placeCount = make('span', 'by-n');
  places.append(placeCount);
  const slices = make('span', 'by-ost');
  const sliceCount = make('b', 'by-tal', '0');
  slices.append(
    makeSymbol(`${sprite}#ostskive`, { viewBox: '0 0 48 48', class: 'by-skive' }),
    sliceCount,
  );
  chip.append(pin(), places, slices);
  return { chip, placeCount, slices, sliceCount };
};

const createCard = () => {
  const card = make('div', 'by-kort');
  card.id = 'by-kort';
  card.hidden = true;
  card.setAttribute('role', 'group');
  card.setAttribute('aria-labelledby', 'by-kort-h');
  const heading = make('h3', 'by-kort-h', 'Byens steder');
  heading.id = 'by-kort-h';
  return { card, heading };
};

const nameOf = stop => stop.querySelector('b')?.textContent.trim() || stop.textContent.trim();

const createEntry = (stop, index) => {
  if (stop.classList.contains('park-ven')) return null;
  const li = make('li', stop.matches('.sal, .sol-port') ? 'by-sal' : '');
  const button = createButton('by-sted');
  button.dataset.stop = String(index);
  const said = make('span', 'by-skjult', ' besøgt');
  button.append(make('span', 'by-navn', nameOf(stop)), make('i', 'by-stempel'), said);
  li.append(button);
  return { stop, li, button, said };
};

const createQuay = () => {
  const button = createButton('by-sted');
  button.append(make('span', 'by-navn', 'Bollehavet'));
  const li = make('li', 'by-havn');
  li.append(button);
  return { button, li };
};

export const createChipParts = (stops, sprite) => {
  const wrap = make('div', 'by-chip-vaerk');
  const line = make('p', 'by-fest');
  line.setAttribute('role', 'status');
  const items = make('ul', 'by-liste');
  const entries = stops.map(createEntry);
  const quay = createQuay();
  items.append(...entries.filter(Boolean).map(entry => entry.li), quay.li);
  const tally = make('p', 'by-ialt');
  return {
    wrap,
    line,
    items,
    entries,
    quay: quay.button,
    tally,
    ...createChip(sprite),
    ...createCard(),
  };
};
