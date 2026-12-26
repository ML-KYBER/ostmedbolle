export const DISTRICTS = [
  'Nørrebro',
  'Østerbro',
  'Indre by',
  'Frederiksberg',
  'Amager',
  'Vesterbro',
  'Nordvest',
];
export const REST_OF_COPENHAGEN = 'Resten af KBH';
export const REST_OF_DENMARK = 'Resten af Danmark';
export const ABROAD = 'Udlandet';
export const COPENHAGEN_CENTRE = { lat: 55.676, lon: 12.568 };

const COPENHAGEN_RADIUS = 15000;
const RADIANS = Math.PI / 180;
const EARTH_DIAMETER = 12742000;

export const angleBetween = (from, to) => {
  const haversine =
    Math.sin(((to.lat - from.lat) * RADIANS) / 2) ** 2 +
    Math.cos(from.lat * RADIANS) *
      Math.cos(to.lat * RADIANS) *
      Math.sin(((to.lon - from.lon) * RADIANS) / 2) ** 2;
  return Math.asin(Math.sqrt(haversine));
};

export const distanceInMeters = (from, to) => EARTH_DIAMETER * angleBetween(from, to);

export const inCopenhagen = place =>
  DISTRICTS.includes(place.by) || distanceInMeters(place, COPENHAGEN_CENTRE) < COPENHAGEN_RADIUS;

const inDenmark = ({ lat, lon }) => lat > 54.5 && lat < 57.8 && lon > 8 && lon < 15.2;

export const regionOf = place => {
  if (inCopenhagen(place)) return 'kbh';
  return inDenmark(place) ? 'dk' : 'verden';
};

/** Its sector on the exchange and its team among the districts: near Copenhagen every town counts for itself. */
export const sectorOf = place => {
  const region = regionOf(place);
  if (region === 'kbh') return place.by;
  return region === 'dk' ? REST_OF_DENMARK : ABROAD;
};

/** The name a visitor would give the area: a part of the city, or what is left around it. */
export const areaOf = place => {
  if (DISTRICTS.includes(place.by)) return place.by;
  if (inCopenhagen(place)) return REST_OF_COPENHAGEN;
  if (place.by === 'Aarhus') return 'Aarhus';
  return inDenmark(place) ? REST_OF_DENMARK : ABROAD;
};
