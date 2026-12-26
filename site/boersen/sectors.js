import { make, makeSvg } from '../assets/js/core/elements.js';
import { oneDecimal } from '../assets/js/core/text.js';
import { formatPrice } from './format.js';

const createBar = percent => {
  const bar = makeSvg('svg', { class: 'sektor-bjaelke', 'aria-hidden': 'true', height: '14' });
  bar.append(
    makeSvg('rect', { class: 'spor', x: '0', y: '0', width: '100%', height: '14', rx: '7' }),
    makeSvg('rect', {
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
  const card = make('li', 'sektor-kort');
  card.append(make('h3', null, sector.by));
  const addFacts = rows => {
    const facts = make('dl', 'sektor-tal');
    for (const [label, value] of rows) {
      const group = make('div');
      group.append(make('dt', null, label), make('dd', null, value));
      facts.append(group);
    }
    return facts;
  };
  card.append(
    addFacts([
      ['Steder', String(sector.count)],
      ['Gennemsnitlig kurs', oneDecimal(sector.meanKurs)],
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
