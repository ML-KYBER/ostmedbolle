import { closestPlaces } from './bake/compare.js';
import { el } from './dom.js';
import { createMapLink, createScoreList } from './score-list.js';

let loaded = null;

export const loadPlaces = () => {
  loaded ??= import('../kort/js/places/place-data.js').then(module => module.steder);
  return loaded;
};

export const nearestTo = async scores => closestPlaces(scores, await loadPlaces());

const card = place => {
  const item = el('li', 'sted-kort');
  item.append(
    el('h3', 'sted-navn', place.name),
    el('p', 'sted-by', place.area),
    createScoreList(place),
    createMapLink(place),
  );
  return item;
};

export const renderPlaces = (list, places) => list.replaceChildren(...places.map(card));
