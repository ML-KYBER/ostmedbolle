import { make } from '../assets/js/core/elements.js';
import { copenhagenDay } from '../assets/js/core/day.js';
import { hashOf } from '../assets/js/core/random.js';
import { oneDecimal } from '../assets/js/core/text.js';
import { closestPlaces } from './bake/compare.js';
import { createMapLink, createScoreList } from './score-list.js';

const ORIGIN = { bolle: 0, smor: 0, ost: 0 };

const bySlug = (a, b) => {
  if (a.slug === b.slug) return 0;
  return a.slug < b.slug ? -1 : 1;
};

export const orderOfTheDay = (places, day = copenhagenDay()) => {
  const candidates = closestPlaces(ORIGIN, places, places.length).sort(bySlug);
  if (!candidates.length) return null;
  const pick = candidates[hashOf(`bestilling-${day}`) % candidates.length];
  return { ...pick, day, place: places.find(place => place.slug === pick.slug) };
};

const distanceTo = (order, scores) => closestPlaces(scores, [order.place], 1)[0].distance;

const CLOSE = [
  [0.5, 'Næsten lige i øjet.'],
  [1.2, 'Tæt på.'],
  [2.5, 'Ikke langt fra.'],
  [Infinity, 'Langt fra.'],
];

const closeLine = distance => CLOSE.find(([limit]) => distance < limit)[1];

export const renderOrderName = (node, order) => {
  node.replaceChildren(
    make('h3', 'bestilling-titel', 'Dagens bestilling'),
    make('p', 'bestilling-sted', `${order.name}, ${order.area}`),
    make('p', 'bestilling-tekst', 'Bag den bolle, de serverer.'),
  );
};

export const renderOrderResult = (node, order, scores) => {
  const distance = distanceTo(order, scores);
  node.replaceChildren(
    make('h3', 'bestilling-titel', 'Dagens bestilling'),
    make('p', 'bestilling-sted', `${order.name}, ${order.area}`),
    createScoreList(order),
    make(
      'p',
      'bestilling-resultat',
      `${closeLine(distance)} Din bolle er ${oneDecimal(distance)} fra bestillingen.`,
    ),
    createMapLink(order),
  );
};
