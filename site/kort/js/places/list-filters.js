import {
  ABROAD,
  DISTRICTS,
  REST_OF_COPENHAGEN,
  REST_OF_DENMARK,
  areaOf,
} from '../../../assets/js/places/geography.js';
import { openingStatus } from '../../../assets/js/places/opening-hours.js';
import { normalizeSearchText } from '../core/words.js';

export const NEAR_ME = { label: 'Nær mig' };
export const OPEN_NOW = {
  label: 'Åbent nu',
  test: place => !place.lukket && openingStatus(place)?.open !== false,
};
export const IN_SUN = {
  label: 'I solen',
  sunny: new Set(),
  test: place => !place.lukket && IN_SUN.sunny.has(place.slug),
};
export const OPEN_NOW_WORDS = ['abent', 'aben', 'aaben', 'aabent', 'abne', 'aabne'];
const AREAS = [...DISTRICTS, REST_OF_COPENHAGEN, 'Aarhus', REST_OF_DENMARK, ABROAD];
const CHEESES = [
  ['Vesterhavsost', 'vesterhavsost'],
  ['Gammel knas', 'gammel knas'],
  ['Danbo', 'danbo'],
  ['Comté', 'comte'],
];
export const FILTERS = [
  NEAR_ME,
  ...AREAS.map(area => ({ label: area, group: 'sted', test: place => areaOf(place) === area })),
  OPEN_NOW,
  IN_SUN,
  { label: 'Score 5+', test: place => place.besog?.[0].bmo >= 5 },
  {
    label: 'Under 35 kr.',
    test: place => place.besog?.[0].pris != null && place.besog[0].pris < 35,
  },
  ...CHEESES.map(([label, cheese]) => ({
    label,
    group: 'ost',
    test: place =>
      place.besog?.some(visit => normalizeSearchText(visit.ostetype || '').includes(cheese)),
  })),
];
