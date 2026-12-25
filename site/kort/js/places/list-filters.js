import { DISTRICTS, areaOf, openingStatus } from './places.js';
import { normalizeSearchText } from '../core/helpers.js';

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
const AREAS = [...DISTRICTS, 'Resten af KBH', 'Aarhus', 'Resten af Danmark', 'Udlandet'];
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
