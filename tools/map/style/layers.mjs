import { HAND, NAME, PARTS } from './settings.mjs';

const GREEN = [
  'national_park',
  'park',
  'cemetery',
  'protected_area',
  'nature_reserve',
  'forest',
  'golf_course',
  'wood',
  'garden',
];
const PARKS = [
  'park',
  'garden',
  'cemetery',
  'nature_reserve',
  'forest',
  'zoo',
  'golf_course',
  'national_park',
];
const WATER = [
  'all',
  ['==', ['geometry-type'], 'Polygon'],
  ['!', ['in', ['get', 'kind'], ['literal', ['swimming_pool', 'fountain']]]],
  ['any', ['==', ['get', 'kind'], 'ocean'], ['>=', ['zoom'], 10]],
];
const zoom = (...stop) => ['interpolate', ['linear'], ['zoom'], ...stop];

const paperLayers = colours => [
  {
    id: 'papir',
    type: 'fill',
    'source-layer': 'earth',
    filter: ['==', '$type', 'Polygon'],
    paint: { 'fill-pattern': colours.paper },
  },
  {
    id: 'skravering',
    type: 'fill',
    'source-layer': 'landuse',
    minzoom: 10,
    filter: ['in', 'kind', ...GREEN],
    paint: { 'fill-pattern': colours.hatching, 'fill-opacity': zoom(10, 0, 12, 1) },
  },
];

const houseOutlines = colours => [
  {
    id: 'huskant',
    type: 'line',
    'source-layer': 'buildings',
    minzoom: 14.5,
    filter: ['in', 'kind', 'building', 'building_part'],
    layout: { 'line-join': 'round' },
    paint: {
      'line-color': colours.house,
      'line-width': zoom(15, 0.5, 18, 1),
      'line-opacity': zoom(14.5, 0, 15.5, 0.85),
    },
  },
];

const shoreLayers = colours => [
  {
    id: 'bolge2',
    type: 'line',
    'source-layer': 'water',
    filter: WATER,
    layout: { 'line-join': 'round' },
    paint: {
      'line-color': colours.waves[1],
      'line-width': 0.75,
      'line-offset': zoom(3, 3, 10, 5, 15, 7, 18, 9),
      'line-opacity': zoom(3, 0.5, 9, 0.8, 11, 0, 14.5, 0, 15.5, 0.85),
    },
  },
  {
    id: 'bolge1',
    type: 'line',
    'source-layer': 'water',
    filter: WATER,
    layout: { 'line-join': 'round' },
    paint: {
      'line-color': colours.waves[0],
      'line-width': 0.85,
      'line-offset': zoom(3, 1.8, 10, 2.8, 14, 3.4, 18, 4.5),
      'line-opacity': zoom(3, 0.6, 12, 1),
    },
  },
  {
    id: 'kyst',
    type: 'line',
    'source-layer': 'water',
    filter: ['==', ['geometry-type'], 'Polygon'],
    layout: { 'line-join': 'round' },
    paint: {
      'line-color': colours.coast,
      'line-width': zoom(3, 0.4, 8, 0.6, 12, 0.8, 14, 1, 18, 1.5),
    },
  },
];

const railLayers = colours => [
  {
    id: 'spor',
    type: 'line',
    'source-layer': 'roads',
    filter: ['all', ['==', 'kind', 'rail'], ['!has', 'is_tunnel']],
    paint: {
      'line-color': colours.rail,
      'line-opacity': 0.85,
      'line-width': ['interpolate', ['exponential', 1.6], ['zoom'], 8, 0.3, 12, 0.8, 18, 2],
    },
  },
  {
    id: 'sveller',
    type: 'line',
    'source-layer': 'roads',
    minzoom: 12.5,
    filter: ['all', ['==', 'kind', 'rail'], ['!has', 'is_tunnel']],
    paint: {
      'line-color': colours.rail,
      'line-width': ['interpolate', ['exponential', 1.6], ['zoom'], 12.5, 3, 18, 8],
      'line-dasharray': [0.2, 2],
      'line-opacity': zoom(12.5, 0, 13.5, 0.7),
    },
  },
];

const parkNames = colours => [
  {
    id: 'parknavne',
    only: 'detalje',
    type: 'symbol',
    'source-layer': 'pois',
    minzoom: 13,
    filter: [
      'all',
      ['in', ['get', 'kind'], ['literal', PARKS]],
      ['>=', ['zoom'], ['coalesce', ['get', 'min_zoom'], 15]],
    ],
    layout: {
      'symbol-sort-key': ['coalesce', ['get', 'min_zoom'], 15],
      'text-field': NAME,
      'text-font': [HAND],
      'text-size': zoom(13, 12, 16, 15),
      'text-max-width': 7,
      'text-padding': 6,
    },
    paint: {
      'text-color': colours.park,
      'text-halo-color': colours.parkHalo,
      'text-halo-width': 1.4,
      'text-halo-blur': 0.4,
    },
  },
];

/** Layers of our own, keyed by the layer of the base style they go before or after. */
export const extraLayers = colours => {
  const before = {};
  const after = {};
  if (PARTS.paper) {
    before.water = paperLayers(colours);
    after.buildings = houseOutlines(colours);
  }
  if (PARTS.water) after.water = shoreLayers(colours);
  if (PARTS.roads) after.roads_rail = railLayers(colours);
  if (PARTS.lettering) after.water_label_lakes = parkNames(colours);
  return { before, after };
};
