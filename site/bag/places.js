import { make } from '../assets/js/core/elements.js';
import { closestPlaces } from './bake/compare.js';
import { createMapLink, createScoreList } from './score-list.js';

let loaded = null;

export const loadPlaces = () => {
  loaded ??= import('../assets/js/places/place-data.js').then(module => module.steder);
  return loaded;
};

export const nearestTo = async scores => closestPlaces(scores, await loadPlaces());

const card = place => {
  const item = make('li', 'sted-kort');
  item.append(
    make('h3', 'sted-navn', place.name),
    make('p', 'sted-by', place.area),
    createScoreList(place),
    createMapLink(place),
  );
  return item;
};

export const renderPlaces = (list, places) => list.replaceChildren(...places.map(card));
