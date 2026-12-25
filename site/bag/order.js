import { copenhagenDay, hashOf } from '../horoskop/horoskop-logic.js';
import { closestPlaces, formatScore } from './bake/compare.js';
import { el } from './dom.js';

const ORIGIN = { bolle: 0, smor: 0, ost: 0 };

export const orderOfTheDay = (places, day = copenhagenDay()) => {
  const candidates = closestPlaces(ORIGIN, places, places.length).sort((a, b) =>
    a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0,
  );
  if (!candidates.length) return null;
  const pick = candidates[hashOf(`bestilling-${day}`) % candidates.length];
  return { ...pick, day, place: places.find(place => place.slug === pick.slug) };
};

export const distanceTo = (order, scores) => closestPlaces(scores, [order.place], 1)[0].distance;

const CLOSE = [
  [0.5, 'Næsten lige i øjet.'],
  [1.2, 'Tæt på.'],
  [2.5, 'Ikke langt fra.'],
  [Infinity, 'Langt fra.'],
];

export const closeLine = distance => CLOSE.find(([limit]) => distance < limit)[1];

export const renderOrderName = (node, order) => {
  node.replaceChildren(
    el('h3', 'bestilling-titel', 'Dagens bestilling'),
    el('p', 'bestilling-sted', `${order.name}, ${order.area}`),
    el('p', 'bestilling-tekst', 'Bag den bolle, de serverer.'),
  );
};

export const renderOrderResult = (node, order, scores) => {
  const distance = distanceTo(order, scores);
  const points = el('dl', 'mini');
  for (const [label, key] of [
    ['Bolle', 'bolle'],
    ['Smør', 'smor'],
    ['Ost', 'ost'],
    ['I alt', 'total'],
  ]) {
    const cell = el('div', key === 'total' ? 'i-alt' : null);
    cell.append(el('dt', null, label), el('dd', null, formatScore(order[key])));
    points.append(cell);
  }
  const link = el('a', 'knap lys', 'Se på kortet');
  link.href = `/kort/#${order.slug}`;
  link.setAttribute('aria-label', `Se ${order.name} på kortet`);
  node.replaceChildren(
    el('h3', 'bestilling-titel', 'Dagens bestilling'),
    el('p', 'bestilling-sted', `${order.name}, ${order.area}`),
    points,
    el(
      'p',
      'bestilling-resultat',
      `${closeLine(distance)} Din bolle er ${formatScore(distance)} fra bestillingen.`,
    ),
    link,
  );
};
