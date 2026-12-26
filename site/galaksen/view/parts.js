import { byId } from '../../assets/js/core/elements.js';

const LANDSCAPE_PHONE = '(orientation: landscape) and (max-height: 520px)';
const PORTRAIT_PHONE = '(max-width: 699px)';

export const parts = {
  wrap: byId('galakse'),
  canvas: byId('laerred'),
  markers: byId('maerker'),
  topbar: byId('topbar'),
  bottom: byId('bund'),
  card: byId('sted'),
  closeCard: byId('luk'),
  legend: byId('forklaring'),
  legendButton: byId('forklaring-knap'),
  tourButton: byId('rundtur'),
  sunButton: byId('til-solen'),
  lost: byId('tabt'),
  searchForm: byId('sog'),
  searchField: byId('sog-felt'),
  searchButton: byId('sog-knap'),
  suggestions: byId('forslag'),
};

export const cardParts = {
  name: byId('k-navn'),
  district: byId('k-by'),
  score: byId('k-score'),
  price: byId('k-pris'),
  cheese: byId('k-ost'),
  date: byId('k-dato'),
  map: byId('k-kort'),
  review: byId('k-anmeldelse'),
};

export const layoutOf = () => {
  if (matchMedia(LANDSCAPE_PHONE).matches) return 'landscape';
  return matchMedia(PORTRAIT_PHONE).matches ? 'portrait' : 'desk';
};

export const isCompact = () => layoutOf() !== 'desk';
