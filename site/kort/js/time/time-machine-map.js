import { median } from '../../../assets/js/core/numbers.js';
import { easeOut } from '../../../assets/js/core/easing.js';
import { map } from '../map/map.js';
import { steder, punkter } from '../places/place-data.js';
import { EMPTY_COLLECTION } from '../map/style.js';
import { monthName, reducedMotion } from '../core/helpers.js';

const POP_ID = 'tid-pop';
const POP_MS = 950;
const POP_LIMIT = 40;

const monthNumber = date => +date.slice(0, 4) * 12 + +date.slice(5, 7) - 1;

const visitsOf = place => [...place.besog].sort((a, b) => (a.dato < b.dato ? -1 : 1));

const timelines = steder.map(visitsOf);
const firstMonths = timelines.map(visits => monthNumber(visits[0].dato));
const lastVisitMonth = Math.max(...timelines.map(visits => monthNumber(visits.at(-1).dato)));
const today = new Date();

const FIRST_MONTH = Math.min(...firstMonths);
const LAST_MONTH = Math.max(lastVisitMonth, today.getFullYear() * 12 + today.getMonth());
export const MONTH_COUNT = LAST_MONTH - FIRST_MONTH + 1;

export const monthLabel = step => {
  const number = FIRST_MONTH + step;
  const month = String((number % 12) + 1).padStart(2, '0');
  return `${monthName(`0000-${month}`, true)} ${Math.floor(number / 12)}`;
};

const latestUntil = (index, month, field) => {
  for (let i = timelines[index].length - 1; i >= 0; i--) {
    const visit = timelines[index][i];
    if (monthNumber(visit.dato) <= month && visit[field] != null) return visit[field];
  }
  return null;
};

const mean = values =>
  values.length ? values.reduce((sum, v) => sum + v, 0) / values.length : null;

const placesBy = step => {
  const month = FIRST_MONTH + step;
  return firstMonths.flatMap((first, index) => (first <= month ? [index] : []));
};

const statsFor = step => {
  const month = FIRST_MONTH + step;
  const indices = placesBy(step);
  const prices = indices.map(i => latestUntil(i, month, 'pris')).filter(v => v != null);
  const scores = indices.map(i => latestUntil(i, month, 'bmo')).filter(v => v != null);
  return {
    count: indices.length,
    price: prices.length ? median(prices) : null,
    score: mean(scores),
  };
};

export const allStats = () => Array.from({ length: MONTH_COUNT }, (_, step) => statsFor(step));

let savedData = null;
let active = false;
let rings = [];
let ringFrame = 0;

const featuresFor = indices => {
  const wanted = new Set(indices);
  return {
    ...punkter,
    features: punkter.features.filter(feature => wanted.has(feature.properties.i)),
  };
};

const drawRings = now => {
  rings = rings.filter(ring => now - ring.start < POP_MS);
  const source = map.getSource(POP_ID);
  if (!source) return;
  source.setData({
    type: 'FeatureCollection',
    features: rings.map(ring => {
      const t = (now - ring.start) / POP_MS;
      const grown = easeOut(t);
      return {
        type: 'Feature',
        geometry: { type: 'Point', coordinates: ring.coordinates },
        properties: { r: 6 + grown * 34, o: 0.95 * (1 - t) },
      };
    }),
  });
  ringFrame = rings.length ? requestAnimationFrame(drawRings) : 0;
};

const popRings = indices => {
  if (reducedMotion.matches || !indices.length) return;
  const start = performance.now();
  for (const i of indices.slice(0, POP_LIMIT))
    rings.push({ start, coordinates: [steder[i].lon, steder[i].lat] });
  if (!ringFrame) ringFrame = requestAnimationFrame(drawRings);
};

export const startMapView = () => {
  const source = map.getSource('steder');
  if (active || !source) return;
  active = true;
  savedData = source.serialize().data;
  map.addSource(POP_ID, { type: 'geojson', data: EMPTY_COLLECTION });
  map.addLayer({
    id: POP_ID,
    type: 'circle',
    source: POP_ID,
    paint: {
      'circle-radius': ['get', 'r'],
      'circle-color': 'rgba(0,0,0,0)',
      'circle-stroke-color': '#FF632C',
      'circle-stroke-width': 3,
      'circle-stroke-opacity': ['get', 'o'],
      'circle-translate': [0, -14],
    },
  });
};

export const showMonthOnMap = (step, previous = null) => {
  if (!active) return;
  const indices = placesBy(step);
  map.getSource('steder').setData(featuresFor(indices));
  if (previous == null || previous >= step) return;
  const seen = new Set(placesBy(previous));
  popRings(indices.filter(i => !seen.has(i)));
};

export const endMapView = () => {
  if (!active) return;
  active = false;
  cancelAnimationFrame(ringFrame);
  ringFrame = 0;
  rings = [];
  if (map.getLayer(POP_ID)) map.removeLayer(POP_ID);
  if (map.getSource(POP_ID)) map.removeSource(POP_ID);
  map.getSource('steder')?.setData(savedData);
  savedData = null;
};
