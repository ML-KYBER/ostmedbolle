export const DISTRICTS = [
  'Nørrebro',
  'Østerbro',
  'Indre by',
  'Frederiksberg',
  'Amager',
  'Vesterbro',
  'Nordvest',
];
export const COPENHAGEN_CENTRE = { lat: 55.676, lon: 12.568 };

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
