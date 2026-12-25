import {
  createPlaceCard,
  drawSvg,
  showListPage,
  showListUnderMessage,
} from '../assets/js/pages/place-cards.js';
import { dateText, priceText, scoreText } from './planets.js';

const COLOURS = {
  floede: '#f1e6cb',
  ost: '#ffb43f',
  orange: '#ff632c',
  skorpe: '#8a5230',
  ukendt: '#8b869c',
};
const SUN_RADIUS = 7;
const MARGIN = 4;

const byId = id => document.getElementById(id);

const element = (tag, className, text) => {
  const node = document.createElement(tag);
  node.className = className;
  node.textContent = text;
  return node;
};

const galaxyDrawing = ({ rings, planets, outer }) => {
  const edge = outer + MARGIN;
  return drawSvg(
    'svg',
    {
      viewBox: [-edge, -edge, edge * 2, edge * 2].join(' '),
      role: 'img',
      'aria-label': 'Tegning af Bollegalaksen set fra oven, med en prik for hvert sted',
    },
    ...rings.map(({ radius }) =>
      drawSvg('circle', { r: radius, fill: 'none', stroke: '#4a5188', 'stroke-width': 0.4 }),
    ),
    drawSvg('circle', { r: SUN_RADIUS, fill: '#ffb43f' }),
    ...planets.map(({ ringIndex, angle, radius, priceClass }) =>
      drawSvg('circle', {
        cx: (Math.cos(angle) * rings[ringIndex].radius).toFixed(2),
        cy: (Math.sin(angle) * rings[ringIndex].radius).toFixed(2),
        r: (radius * 1.7).toFixed(2),
        fill: COLOURS[priceClass],
      }),
    ),
  );
};

const tie = text => text.replace(/ /g, '\u00a0');

const factsOf = ({ cheese, price, date }) =>
  `Ost: ${cheese ?? 'ikke oplyst'}. ${tie(`Pris: ${priceText(price).replace(/\.?$/, '.')}`)} Besøgt ${tie(dateText(date))}.`;

const whereOf = ({ district, score }, ringName) =>
  `${district === ringName ? '' : `${district}, `}BMO-score ${scoreText(score)}`;

const cardOf = (planet, ringName) =>
  createPlaceCard(
    {
      slug: planet.slug,
      name: planet.name,
      where: whereOf(planet, ringName),
      closed: planet.closed,
      facts: factsOf(planet),
      links: [
        ['Se på kortet', `/kort/#${planet.slug}`],
        ['Se i tårnet', `/taarnet/#${planet.slug}`],
        ...(planet.instagram ? [['Anmeldelsen', planet.instagram]] : []),
      ],
    },
    'h4',
  );

const ringSection = ({ name, first, count }, planets) => {
  const section = document.createElement('section');
  const list = element('ol', 'fald-liste', '');
  const members = planets.slice(first, first + count).sort((a, b) => b.score - a.score);
  list.append(...members.map(planet => cardOf(planet, name)));
  section.append(element('h3', 'fald-ring', name), list);
  return section;
};

const fill = galaxy => {
  if (byId('fald-ringe').childElementCount) return;
  byId('fald-galakse').append(galaxyDrawing(galaxy));
  byId('fald-ringe').append(...galaxy.rings.map(ring => ringSection(ring, galaxy.planets)));
};

const linkedSlug = ({ planets }) => {
  try {
    const slug = decodeURIComponent(location.hash.slice(1)).toLowerCase();
    return planets.find(planet => planet.slug === slug)?.slug;
  } catch {
    return undefined;
  }
};

export const showFallback = galaxy => {
  fill(galaxy);
  showListPage(['galakse', 'bund', 'sog'], linkedSlug(galaxy));
};

export const showPlacesUnderMessage = galaxy => {
  fill(galaxy);
  showListUnderMessage(true);
};

export const hidePlacesUnderMessage = () => showListUnderMessage(false);
