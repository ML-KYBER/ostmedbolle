import { createElement, formatPrice, formatScore } from './format.js';

const SVG_NAMESPACE = 'http://www.w3.org/2000/svg';

const createSvg = (tag, attributes) => {
  const node = document.createElementNS(SVG_NAMESPACE, tag);
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
  return node;
};

const createBar = percent => {
  const bar = createSvg('svg', { class: 'sektor-bjaelke', 'aria-hidden': 'true', height: '14' });
  bar.append(
    createSvg('rect', { class: 'spor', x: '0', y: '0', width: '100%', height: '14', rx: '7' }),
    createSvg('rect', {
      class: 'fyld',
      x: '1',
      y: '1',
      width: `${Math.round(percent * 0.96)}%`,
      height: '12',
      rx: '6',
    }),
  );
  return bar;
};

const createCard = (sector, maxMedian) => {
  const card = createElement('li', 'sektor-kort');
  card.append(createElement('h3', null, sector.by));
  const addFacts = rows => {
    const facts = createElement('dl', 'sektor-tal');
    for (const [label, value] of rows) {
      const group = createElement('div');
      group.append(createElement('dt', null, label), createElement('dd', null, value));
      facts.append(group);
    }
    return facts;
  };
  card.append(
    addFacts([
      ['Steder', String(sector.count)],
      ['Gennemsnitlig kurs', formatScore(sector.meanKurs)],
    ]),
    addFacts([['Typisk pris', formatPrice(sector.medianPris)]]),
    createBar(Math.round((100 * sector.medianPris) / maxMedian)),
  );
  return card;
};

export function renderSectors(host, sectors) {
  const maxMedian = Math.max(...sectors.map(sector => sector.medianPris));
  host.replaceChildren(...sectors.map(sector => createCard(sector, maxMedian)));
}
