import { closestPlaces, formatScore } from './bake/compare.js';
import { el } from './dom.js';

let loaded = null;

export const loadPlaces = () => {
  loaded ??= import('../kort/js/places/place-data.js').then(module => module.steder);
  return loaded;
};

export const nearestTo = async scores => closestPlaces(scores, await loadPlaces());

const card = place => {
  const item = el('li', 'sted-kort');
  const points = el('dl', 'mini');
  for (const [label, key] of [
    ['Bolle', 'bolle'],
    ['Smør', 'smor'],
    ['Ost', 'ost'],
    ['I alt', 'total'],
  ]) {
    const cell = el('div', key === 'total' ? 'i-alt' : null);
    cell.append(el('dt', null, label), el('dd', null, formatScore(place[key])));
    points.append(cell);
  }
  const link = el('a', 'knap lys', 'Se på kortet');
  link.href = `/kort/#${place.slug}`;
  link.setAttribute('aria-label', `Se ${place.name} på kortet`);
  item.append(el('h3', 'sted-navn', place.name), el('p', 'sted-by', place.area), points, link);
  return item;
};

export const renderPlaces = (list, places) => list.replaceChildren(...places.map(card));
