import { steder } from '../../../assets/js/places/place-data.js';
import { map } from '../map/map.js';
import { EMPTY_COLLECTION } from '../map/style.js';
import { reducedMotion } from '../core/page.js';
import { state } from '../core/state.js';
import { SHADE_ZOOM, createShadeLayer } from './shade-layer.js';
import { doorOf } from './door-sun.js';

const FADE = 500;
const ABOVE = 'rute-kant';
const HOUSES = {
  source: 'detalje',
  'source-layer': 'buildings',
  filter: ['in', 'kind', 'building', 'building_part'],
};
const PIN_SIZE = ['interpolate', ['linear'], ['zoom'], 3, 0.7, 12, 0.9, 16, 1.05];
const IS_SUNNY = ['case', ['boolean', ['feature-state', 'sol'], false], 1, 0];
const NONE = ['==', ['get', 'i'], -1];

let layer = null;
let sunny = new Set();
let visible = false;
let fading = 0;

const whenClose = opacity => [
  'interpolate',
  ['linear'],
  ['zoom'],
  SHADE_ZOOM.none,
  0,
  SHADE_ZOOM.full,
  opacity,
];

const sunMark = (id, filter, size) => ({
  id,
  type: 'symbol',
  source: 'steder',
  filter,
  layout: {
    'icon-image': 'sol',
    'icon-size': size,
    'icon-allow-overlap': true,
    'icon-ignore-placement': true,
    'icon-offset': [-16, -13],
  },
  paint: { 'icon-opacity': IS_SUNNY },
});

const addLayers = () => {
  if (!map.getLayer(layer.id)) map.addLayer(layer, map.getLayer('sol-huse') ? 'sol-huse' : ABOVE);
  if (map.getLayer('sol-huse')) return;
  const transition = { duration: FADE };
  map.addLayer(
    {
      id: 'sol-huse',
      type: 'fill',
      ...HOUSES,
      paint: {
        'fill-color': '#F3E7D2',
        'fill-antialias': false,
        'fill-opacity': 0,
        'fill-opacity-transition': transition,
      },
    },
    ABOVE,
  );
  map.addLayer(
    {
      id: 'sol-huskant',
      type: 'line',
      ...HOUSES,
      paint: {
        'line-color': '#B8996F',
        'line-width': 0.8,
        'line-opacity': 0,
        'line-opacity-transition': transition,
      },
    },
    ABOVE,
  );
  map.addSource('sol-doer', { type: 'geojson', data: EMPTY_COLLECTION });
  map.addLayer(
    {
      id: 'sol-doer',
      type: 'circle',
      source: 'sol-doer',
      minzoom: 14.5,
      paint: {
        'circle-radius': ['interpolate', ['linear'], ['zoom'], 14.5, 2.5, 18, 7],
        'circle-color': ['case', ['get', 'sol'], '#FFB43F', '#A79C9C'],
        'circle-stroke-color': '#2B1D14',
        'circle-stroke-width': 2,
      },
    },
    ABOVE,
  );
  map.addLayer(sunMark('sol-maerker', NONE, PIN_SIZE), 'valgt-puls');
  map.addLayer(sunMark('sol-valgt', NONE, 1.35));
};

const fadeShade = (from, to) => {
  cancelAnimationFrame(fading);
  const begin = performance.now();
  const step = now => {
    const share = reducedMotion.matches ? 1 : Math.min(1, Math.max(0, now - begin) / FADE);
    layer.setStrength(from + (to - from) * share);
    if (share < 1) fading = requestAnimationFrame(step);
    else if (!to) hideLayers();
  };
  step(begin);
};

const paintHouses = () => {
  map.setPaintProperty('sol-huse', 'fill-opacity', visible ? whenClose(1) : 0);
  map.setPaintProperty('sol-huskant', 'line-opacity', visible ? whenClose(0.8) : 0);
};

const hideLayers = () => {
  for (const id of ['sol-huse', 'sol-huskant', 'sol-doer', 'sol-maerker', 'sol-valgt'])
    map.setLayoutProperty(id, 'visibility', visible ? 'visible' : 'none');
};

export const markSelected = () => {
  const index = state.activePlace;
  map.setFilter('sol-maerker', ['all', ['!', ['has', 'point_count']], ['!=', ['get', 'i'], index]]);
  map.setFilter('sol-valgt', ['==', ['get', 'i'], index]);
};

export const markSunny = slugs => {
  const next = new Set(
    steder.flatMap((place, index) => (!place.lukket && slugs.has(place.slug) ? [index] : [])),
  );
  for (const index of sunny)
    if (!next.has(index)) map.setFeatureState({ source: 'steder', id: index }, { sol: false });
  for (const index of next)
    if (!sunny.has(index)) map.setFeatureState({ source: 'steder', id: index }, { sol: true });
  sunny = next;
  return next.size;
};

export const markDoor = (slug, isSunny) => {
  const door = slug && doorOf(slug);
  map.getSource('sol-doer').setData(
    door
      ? {
          type: 'Feature',
          geometry: { type: 'Point', coordinates: [door.lon, door.lat] },
          properties: { sol: isSunny },
        }
      : EMPTY_COLLECTION,
  );
};

export const showSunLayers = onChange => {
  if (!layer) {
    layer = createShadeLayer(onChange);
    map.on('webglcontextrestored', () =>
      map.once('style.load', () => {
        for (const index of sunny)
          map.setFeatureState({ source: 'steder', id: index }, { sol: true });
        if (visible) addLayers();
      }),
    );
  }
  visible = true;
  addLayers();
  hideLayers();
  paintHouses();
  markSelected();
  fadeShade(0, 1);
  return layer;
};

export const hideSunLayers = () => {
  visible = false;
  paintHouses();
  fadeShade(1, 0);
};
