import { steder } from '../../../assets/js/places/place-data.js';
import { actions, state } from '../core/state.js';

export const COPENHAGEN_BOUNDS = [
  [12.515, 55.655],
  [12.61, 55.715],
];
export const PLACE_SLUGS = steder.map(place => place.slug);

export const PLACES_BY_SCORE = steder
  .map((_, i) => i)
  .sort(
    (a, b) =>
      (steder[a].lukket ?? 0) - (steder[b].lukket ?? 0) ||
      (steder[b].besog[0].bmo ?? -1) - (steder[a].besog[0].bmo ?? -1) ||
      steder[a].navn.localeCompare(steder[b].navn, 'da'),
  );

export const activePlace = () => steder[state.activePlace] ?? state.unvisited;

export const showPlace = (place, flight, fromKeyboard) => {
  const index = steder.indexOf(place);
  if (index >= 0) actions.openPlace(index, flight, fromKeyboard);
  else actions.openUnvisited(place, flight, fromKeyboard);
};

export const locationOf = place =>
  place.adresse ? `${place.adresse.replace(/ (?=\S+$)/, '\u00a0')}, ${place.by}` : place.by;

export const boundsOf = places =>
  places.reduce(
    (bounds, place) => [
      [Math.min(bounds[0][0], place.lon), Math.min(bounds[0][1], place.lat)],
      [Math.max(bounds[1][0], place.lon), Math.max(bounds[1][1], place.lat)],
    ],
    [
      [180, 90],
      [-180, -90],
    ],
  );
