import { byId, makeSvg } from '../assets/js/core/elements.js';
import {
  createPlaceCard,
  showListPage,
  showListUnderMessage,
} from '../assets/js/pages/place-cards.js';
import { longDate, priceText } from '../assets/js/core/text.js';
import { linkedNiche } from './guide/deep-link.js';
import { cheeseText, gradeText } from './guide/page-text.js';

const INK = '#2b1d14';

const towerDrawing = niches => {
  const lined = { stroke: INK, 'stroke-width': 3, 'stroke-linejoin': 'round' };
  const svg = makeSvg('svg', {
    viewBox: '0 0 220 400',
    role: 'img',
    'aria-label': 'Tegning af Bolletårnet med en rampe op langs væggen',
  });
  const turns = 7;
  const ramp = [];
  for (let turn = 0; turn < turns; turn++) {
    const y = 360 - turn * 46;
    ramp.push(`M38 ${y}L182 ${y - 23}L38 ${y - 46}`);
  }
  svg.append(
    makeSvg('rect', { x: 30, y: 40, width: 160, height: 330, fill: '#fff9ee', ...lined }),
    makeSvg('rect', { x: 22, y: 28, width: 176, height: 16, rx: 3, fill: '#c0663a', ...lined }),
    makeSvg('path', {
      d: ramp.join(''),
      fill: 'none',
      stroke: '#e2b878',
      'stroke-width': 9,
      'stroke-linecap': 'round',
    }),
    makeSvg('path', { d: ramp.join(''), fill: 'none', ...lined, 'stroke-width': 2 }),
    makeSvg('path', { d: 'M96 370v-30a14 14 0 0 1 28 0v30z', fill: '#7a4a2a', ...lined }),
  );
  const count = Math.min(niches.length, 14);
  for (let i = 0; i < count; i++) {
    const turn = Math.floor(i / 2);
    const y = 346 - turn * 46 - (i % 2 ? 22 : 0);
    const x = i % 2 ? 150 : 70;
    svg.append(
      makeSvg('ellipse', {
        cx: x,
        cy: y,
        rx: 9,
        ry: 7,
        fill: '#a05a2d',
        ...lined,
        'stroke-width': 2,
      }),
    );
  }
  return svg;
};

const factsOf = niche => {
  const price = priceText(niche.price).replace(/\.?$/, '.');
  return `Bolle ${gradeText(niche.bun)}, smør ${gradeText(niche.butter)}, ost ${gradeText(niche.cheese)}. Ost: ${cheeseText(niche)}. Pris: ${price} Besøgt ${longDate(niche.date)}.`;
};

const cardOf = niche =>
  createPlaceCard({
    slug: niche.slug,
    name: niche.name,
    where: `${niche.area}, BMO-score ${gradeText(niche.total)}`,
    closed: niche.closed,
    facts: factsOf(niche),
    links: [
      ['Se på kortet', `/kort/#${niche.slug}`],
      ['Se i galaksen', `/galaksen/#${niche.slug}`],
      ...(niche.link ? [['Anmeldelsen', niche.link]] : []),
    ],
  });

const fill = niches => {
  if (byId('fald-liste').childElementCount) return;
  byId('fald-taarn').append(towerDrawing(niches));
  byId('fald-liste').append(...niches.map(cardOf));
};

export const showFallback = niches => {
  fill(niches);
  showListPage(['taarn', 'bund', 'sidekant', 'alle', 'sog'], linkedNiche(niches)?.slug);
};

export const showPlacesUnderMessage = niches => {
  fill(niches);
  showListUnderMessage(true);
};

export const hidePlacesUnderMessage = () => showListUnderMessage(false);
