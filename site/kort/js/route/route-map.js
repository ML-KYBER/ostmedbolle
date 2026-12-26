import { oneDecimal } from '../../../assets/js/core/text.js';
import { easeOut } from '../../../assets/js/core/easing.js';
import { fitPadding, map } from '../map/map.js';
import { EMPTY_COLLECTION } from '../map/style.js';
import { narrowScreen, query, reducedMotion } from '../core/helpers.js';

const DRAW_MS = 1200;
const PIN_OPACITY = ['case', ['has', 'l'], 0.45, 1];

let drawing = 0;
let shownLine = null;
let dimmed = false;

const lineFeature = coordinates => ({
  type: 'Feature',
  properties: {},
  geometry: { type: 'LineString', coordinates },
});

const stepLength = (a, b) => {
  const cosLat = Math.cos((((a[1] + b[1]) / 2) * Math.PI) / 180);
  return Math.hypot(a[1] - b[1], (a[0] - b[0]) * cosLat);
};

const partOfLine = (coordinates, steps, total, share) => {
  const goal = total * share;
  const part = [coordinates[0]];
  let walked = 0;
  for (let i = 1; i < coordinates.length; i++) {
    if (walked + steps[i - 1] >= goal) {
      const t = steps[i - 1] ? (goal - walked) / steps[i - 1] : 0;
      const [a, b] = [coordinates[i - 1], coordinates[i]];
      part.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
      return part;
    }
    walked += steps[i - 1];
    part.push(coordinates[i]);
  }
  return part;
};

const drawLine = coordinates => {
  const source = map.getSource('rute');
  const run = ++drawing;
  if (coordinates.length < 2) {
    source.setData(EMPTY_COLLECTION);
    return;
  }
  if (reducedMotion.matches) {
    source.setData(lineFeature(coordinates));
    return;
  }
  const steps = coordinates.slice(1).map((point, i) => stepLength(coordinates[i], point));
  const total = steps.reduce((sum, step) => sum + step, 0);
  const started = performance.now();
  const frame = now => {
    if (run !== drawing) return;
    const share = Math.min(1, (now - started) / DRAW_MS);
    const eased = easeOut(share);
    source.setData(
      lineFeature(share < 1 ? partOfLine(coordinates, steps, total, eased) : coordinates),
    );
    if (share < 1) requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
};

export const showRouteOnMap = ({ coordinates, stops, selected }, animate) => {
  if (!map.getSource('rute')) return;
  const key = JSON.stringify(coordinates);
  if (key !== shownLine || !animate) {
    if (animate) drawLine(coordinates);
    else {
      drawing++;
      map
        .getSource('rute')
        .setData(coordinates.length > 1 ? lineFeature(coordinates) : EMPTY_COLLECTION);
    }
    shownLine = key;
  }
  map.getSource('rute-stop').setData({
    type: 'FeatureCollection',
    features: stops.map((stop, i) => ({
      type: 'Feature',
      properties: {
        i: stop.index,
        n: String(i + 1),
        b: stop.place.bun,
        s: stop.place.besog[0]?.bmo != null ? oneDecimal(stop.place.besog[0].bmo) : '',
      },
      geometry: { type: 'Point', coordinates: [stop.place.lon, stop.place.lat] },
    })),
  });
  map.setFilter('rute-stop', ['!=', ['get', 'i'], selected]);
  const indices = stops.map(stop => stop.index);
  map.setPaintProperty('boller', 'icon-opacity', [
    'case',
    ['in', ['get', 'i'], ['literal', indices]],
    1,
    ['has', 'l'],
    0.3,
    0.5,
  ]);
  map.setPaintProperty('bunker', 'icon-opacity', 0.3);
  map.setPaintProperty('flere', 'icon-opacity', 0.3);
  dimmed = true;
};

export const hideRouteOnMap = () => {
  if (!map.getSource('rute')) return;
  drawing++;
  shownLine = null;
  map.getSource('rute').setData(EMPTY_COLLECTION);
  map.getSource('rute-stop').setData(EMPTY_COLLECTION);
  if (dimmed) {
    map.setPaintProperty('boller', 'icon-opacity', PIN_OPACITY);
    map.setPaintProperty('bunker', 'icon-opacity', 1);
    map.setPaintProperty('flere', 'icon-opacity', 1);
    dimmed = false;
  }
};

export const lineBounds = points => {
  const lons = points.map(point => point[0]);
  const lats = points.map(point => point[1]);
  return [
    [Math.min(...lons), Math.min(...lats)],
    [Math.max(...lons), Math.max(...lats)],
  ];
};

export const fitRoute = points => {
  if (!points.length) return;
  const sheet = query('#sted');
  const base = fitPadding();
  const top = query('.top');
  const padding = narrowScreen.matches
    ? {
        ...base,
        top: top.offsetTop + top.offsetHeight + 24,
        bottom: Math.min(
          innerHeight * 0.6,
          parseFloat(getComputedStyle(sheet).bottom) + sheet.offsetHeight + 24,
        ),
      }
    : { ...base, left: sheet.offsetLeft + sheet.offsetWidth + 48 };
  map.fitBounds(lineBounds(points), {
    padding,
    absolutePadding: true,
    maxZoom: 16,
    duration: reducedMotion.matches ? 0 : 900,
  });
};
