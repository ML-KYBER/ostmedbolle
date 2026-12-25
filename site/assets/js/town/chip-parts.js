import { el, symbol } from './figures.js';

const SVG = 'http://www.w3.org/2000/svg';

const pin = () => {
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('class', 'by-pin');
  for (const [tag, attributes] of [
    ['path', { d: 'M12 21.5s-6.5-5.9-6.5-11a6.5 6.5 0 0 1 13 0c0 5.1-6.5 11-6.5 11z' }],
    ['circle', { cx: 12, cy: 10.5, r: 2.2 }],
  ]) {
    const part = document.createElementNS(SVG, tag);
    for (const [name, value] of Object.entries(attributes)) part.setAttribute(name, value);
    svg.append(part);
  }
  return svg;
};

const createButton = className => {
  const button = el('button', className);
  button.type = 'button';
  return button;
};

const createChip = sprite => {
  const chip = createButton('by-chip');
  chip.setAttribute('aria-expanded', 'false');
  chip.setAttribute('aria-controls', 'by-kort');
  const places = el('span', 'by-steder');
  const placeCount = el('span', 'by-n');
  places.append(placeCount);
  const slices = el('span', 'by-ost');
  const sliceCount = el('b', 'by-tal', '0');
  slices.append(symbol(`${sprite}#ostskive`, '0 0 48 48', 'by-skive'), sliceCount);
  chip.append(pin(), places, slices);
  return { chip, placeCount, slices, sliceCount };
};

const createCard = () => {
  const card = el('div', 'by-kort');
  card.id = 'by-kort';
  card.hidden = true;
  card.setAttribute('role', 'group');
  card.setAttribute('aria-labelledby', 'by-kort-h');
  const heading = el('h3', 'by-kort-h', 'Byens steder');
  heading.id = 'by-kort-h';
  return { card, heading };
};

const nameOf = stop => stop.querySelector('b')?.textContent.trim() || stop.textContent.trim();

const createEntry = (stop, index) => {
  if (stop.classList.contains('park-ven')) return null;
  const li = el('li', stop.matches('.sal, .sol-port') ? 'by-sal' : '');
  const button = createButton('by-sted');
  button.dataset.stop = String(index);
  const said = el('span', 'by-skjult', ' besøgt');
  button.append(el('span', 'by-navn', nameOf(stop)), el('i', 'by-stempel'), said);
  li.append(button);
  return { stop, li, button, said };
};

const createQuay = () => {
  const button = createButton('by-sted');
  button.append(el('span', 'by-navn', 'Bollehavet'));
  const li = el('li', 'by-havn');
  li.append(button);
  return { button, li };
};

export const createChipParts = (stops, sprite) => {
  const wrap = el('div', 'by-chip-vaerk');
  const line = el('p', 'by-fest');
  line.setAttribute('role', 'status');
  const items = el('ul', 'by-liste');
  const entries = stops.map(createEntry);
  const quay = createQuay();
  items.append(...entries.filter(Boolean).map(entry => entry.li), quay.li);
  const tally = el('p', 'by-ialt');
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
