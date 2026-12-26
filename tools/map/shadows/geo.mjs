const RADIANS = Math.PI / 180;
const CENTRAL_MERIDIAN = 9 * RADIANS;
const SCALE = 0.9996;
const FALSE_EAST = 500000;
const FLATTENING = 1 / 298.257222101;
const N = FLATTENING / (2 - FLATTENING);
const RADIUS = (6378137 / (1 + N)) * (1 + N ** 2 / 4 + N ** 4 / 64);
const ECCENTRICITY = (2 * Math.sqrt(N)) / (1 + N);
const FORWARD = [
  N / 2 - (2 * N ** 2) / 3 + (5 * N ** 3) / 16,
  (13 * N ** 2) / 48 - (3 * N ** 3) / 5,
  (61 * N ** 3) / 240,
];
const INVERSE = [
  N / 2 - (2 * N ** 2) / 3 + (37 * N ** 3) / 96,
  N ** 2 / 48 + N ** 3 / 15,
  (17 * N ** 3) / 480,
];
const LATITUDE = [
  2 * N - (2 * N ** 2) / 3 - 2 * N ** 3,
  (7 * N ** 2) / 3 - (8 * N ** 3) / 5,
  (56 * N ** 3) / 15,
];

export const ORIGIN = { east: 715000, north: 6160000 };
export const BOX = { x: 1900, y: 9100, width: 12700, height: 12950 };
export const CITY_LATITUDE = 55.68;

export const toLocal = (lon, lat) => {
  const sine = Math.sin(lat * RADIANS);
  const across = lon * RADIANS - CENTRAL_MERIDIAN;
  const t = Math.sinh(Math.atanh(sine) - ECCENTRICITY * Math.atanh(ECCENTRICITY * sine));
  const xi = Math.atan2(t, Math.cos(across));
  const eta = Math.atanh(Math.sin(across) / Math.sqrt(1 + t * t));
  let north = xi;
  let east = eta;
  FORWARD.forEach((factor, i) => {
    const k = 2 * (i + 1);
    north += factor * Math.sin(k * xi) * Math.cosh(k * eta);
    east += factor * Math.cos(k * xi) * Math.sinh(k * eta);
  });
  return [FALSE_EAST + SCALE * RADIUS * east - ORIGIN.east, SCALE * RADIUS * north - ORIGIN.north];
};

export const toLonLat = (x, y) => {
  const xi = (y + ORIGIN.north) / (SCALE * RADIUS);
  const eta = (x + ORIGIN.east - FALSE_EAST) / (SCALE * RADIUS);
  let north = xi;
  let east = eta;
  INVERSE.forEach((factor, i) => {
    const k = 2 * (i + 1);
    north -= factor * Math.sin(k * xi) * Math.cosh(k * eta);
    east -= factor * Math.cos(k * xi) * Math.sinh(k * eta);
  });
  const conformal = Math.asin(Math.sin(north) / Math.cosh(east));
  const lat = LATITUDE.reduce(
    (sum, factor, i) => sum + factor * Math.sin(2 * (i + 1) * conformal),
    conformal,
  );
  return [
    (CENTRAL_MERIDIAN + Math.atan2(Math.sinh(east), Math.cos(north))) / RADIANS,
    lat / RADIANS,
  ];
};

export const toMercator = (lon, lat) => {
  const sine = Math.sin(lat * RADIANS);
  return [(lon + 180) / 360, 0.5 - Math.log((1 + sine) / (1 - sine)) / (4 * Math.PI)];
};

export const fromMercator = (x, y) => [
  x * 360 - 180,
  Math.atan(Math.sinh(Math.PI * (1 - 2 * y))) / RADIANS,
];

const northOf = (lon, lat) => {
  const [x, y] = toLocal(lon, lat);
  const [northX, northY] = toLocal(lon, lat + 0.01);
  return Math.atan2(northX - x, northY - y) / RADIANS;
};

export const GRID_TURN = northOf(12.57, CITY_LATITUDE);
