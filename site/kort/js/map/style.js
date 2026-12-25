import { lag as baseLayers } from '../../stil.js?v=2';
import { punkter, stationer } from '../places/place-data.js';

export const EMPTY_COLLECTION = { type: 'FeatureCollection', features: [] };

const pinImage = kind => [
  'concat',
  kind,
  ['get', 'b'],
  ':',
  ['get', 's'],
  ['case', ['has', 'f'], '*', ''],
];
const PLACE_PIN_IMAGE = pinImage('p');
const UNVISITED_PIN_IMAGE = [
  'concat',
  'f',
  ['get', 'b'],
  ':',
  ['get', 's'],
  ['case', ['has', 'l'], '*', ''],
];
export const UNVISITED_ZOOM = 12.5;

const stationPoints = {
  type: 'FeatureCollection',
  features: stationer.map((station, index) => ({
    type: 'Feature',
    id: index,
    geometry: { type: 'Point', coordinates: [station.lon, station.lat] },
    properties: { j: index, t: station.typer, navn: station.navn },
  })),
};

const tileSource = (name, minzoom, maxzoom) => ({
  type: 'vector',
  tiles: [`pmt://${name}/{z}/{x}/{y}`],
  minzoom,
  maxzoom,
});

const stationLayers = theme => {
  const [textColor, selectedTextColor, haloColor] =
    theme === 'nat' ? ['#A3ABCF', '#EDEFFA', '#1B2440'] : ['#6B5A4C', '#2B1D14', '#F9F3E8'];
  const labelLayout = {
    'text-font': ['Noto Sans Medium'],
    'text-optional': true,
    'text-max-width': 8,
  };
  return [
    {
      id: 'stationer',
      type: 'symbol',
      source: 'stationer',
      minzoom: 14,
      layout: {
        ...labelLayout,
        'icon-image': ['concat', 't', ['get', 't']],
        'icon-size': ['interpolate', ['linear'], ['zoom'], 14, 0.85, 17, 1.1],
        'text-field': ['step', ['zoom'], '', 15, ['get', 'navn']],
        'text-size': 11,
        'text-anchor': 'top',
        'text-offset': [0, 0.95],
      },
      paint: { 'text-color': textColor, 'text-halo-color': haloColor, 'text-halo-width': 1.4 },
    },
    {
      id: 'valgt-st',
      type: 'symbol',
      source: 'stationer',
      filter: ['==', ['get', 'j'], -1],
      layout: {
        ...labelLayout,
        'icon-image': ['concat', 't', ['get', 't'], '!'],
        'icon-size': 1.15,
        'icon-allow-overlap': true,
        'text-field': ['get', 'navn'],
        'text-size': 12,
        'text-variable-anchor': ['top', 'bottom', 'right', 'left'],
        'text-radial-offset': 1.1,
      },
      paint: {
        'text-color': selectedTextColor,
        'text-halo-color': haloColor,
        'text-halo-width': 1.6,
      },
    },
  ];
};

const routeLayers = theme => {
  const [edge, line] = theme === 'nat' ? ['#0B1020', '#FFB43F'] : ['#FFF9EE', '#FF632C'];
  const layout = { 'line-join': 'round', 'line-cap': 'round' };
  return [
    {
      id: 'rute-kant',
      type: 'line',
      source: 'rute',
      layout,
      paint: {
        'line-color': edge,
        'line-opacity': 0.92,
        'line-width': ['interpolate', ['linear'], ['zoom'], 11, 5, 14, 8, 17, 12],
      },
    },
    {
      id: 'rute-streg',
      type: 'line',
      source: 'rute',
      layout,
      paint: {
        'line-color': line,
        'line-width': ['interpolate', ['linear'], ['zoom'], 11, 2.2, 14, 3.6, 17, 5.5],
        'line-dasharray': [0.1, 1.9],
      },
    },
  ];
};

export const themeLayers = theme => {
  const base = baseLayers[theme];
  const lastDrawn = base.findLastIndex(layer => layer.type !== 'symbol') + 1;
  return [
    ...base.slice(0, lastDrawn),
    ...routeLayers(theme),
    ...base.slice(lastDrawn),
    ...stationLayers(theme),
  ];
};

export const buildMapStyle = theme => ({
  version: 8,
  glyphs: `${location.origin}/kort/fonts/{fontstack}/{range}.pbf`,
  sources: {
    verden: tileSource('verden', 0, 5),
    region: tileSource('region', 6, 10),
    detalje: tileSource('detalje', 11, 14),
    steder: {
      type: 'geojson',
      data: punkter,
      cluster: true,
      clusterRadius: 42,
      clusterMaxZoom: 13,
    },
    stationer: { type: 'geojson', data: stationPoints },
    kandidater: { type: 'geojson', data: EMPTY_COLLECTION },
    flere: { type: 'geojson', data: EMPTY_COLLECTION },
    rute: { type: 'geojson', data: EMPTY_COLLECTION },
    'rute-stop': { type: 'geojson', data: EMPTY_COLLECTION },
  },
  layers: [
    ...themeLayers(theme),
    {
      id: 'flere',
      type: 'symbol',
      source: 'flere',
      minzoom: UNVISITED_ZOOM,
      layout: {
        'icon-image': UNVISITED_PIN_IMAGE,
        'icon-size': ['interpolate', ['linear'], ['zoom'], 12.5, 0.85, 16, 1.1],
        'icon-allow-overlap': ['step', ['zoom'], false, 16, true],
        'icon-anchor': 'bottom',
        'icon-offset': [4, -2],
        'symbol-sort-key': ['-', ['get', 'n']],
      },
    },
    {
      id: 'bunker',
      type: 'symbol',
      source: 'steder',
      filter: ['has', 'point_count'],
      layout: {
        'icon-image': ['concat', 'c', ['to-string', ['get', 'point_count']]],
        'icon-size': 1,
        'icon-allow-overlap': true,
        'icon-anchor': 'center',
      },
    },
    {
      id: 'boller',
      type: 'symbol',
      source: 'steder',
      filter: ['!', ['has', 'point_count']],
      layout: {
        'icon-image': PLACE_PIN_IMAGE,
        'icon-size': ['interpolate', ['linear'], ['zoom'], 3, 0.7, 12, 0.9, 16, 1.05],
        'icon-allow-overlap': true,
        'icon-anchor': 'bottom',
        'icon-offset': [6, -2],
        'symbol-sort-key': ['get', 'n'],
      },
      paint: { 'icon-opacity': ['case', ['has', 'l'], 0.45, 1] },
    },
    {
      id: 'valgt-puls',
      type: 'circle',
      source: 'steder',
      filter: ['==', ['get', 'i'], -1],
      paint: {
        'circle-radius': 0,
        'circle-color': 'rgba(0,0,0,0)',
        'circle-stroke-color': '#FF632C',
        'circle-stroke-width': 3,
        'circle-stroke-opacity': 0,
        'circle-translate': [0, -14],
      },
    },
    {
      id: 'valgt',
      type: 'symbol',
      source: 'steder',
      filter: ['==', ['get', 'i'], -1],
      layout: {
        'icon-image': pinImage('v'),
        'icon-size': 1.35,
        'icon-allow-overlap': true,
        'icon-anchor': 'bottom',
        'icon-offset': [6, -2],
      },
    },
    {
      id: 'flere-valgt',
      type: 'symbol',
      source: 'flere',
      filter: ['==', ['get', 'i'], -1],
      layout: {
        'icon-image': ['concat', UNVISITED_PIN_IMAGE, '!'],
        'icon-size': 1.5,
        'icon-allow-overlap': true,
        'icon-anchor': 'bottom',
        'icon-offset': [4, -2],
      },
    },
    {
      id: 'spoeg',
      type: 'symbol',
      source: 'kandidater',
      layout: {
        'icon-image': [
          'concat',
          'g',
          ['to-string', ['get', 'b']],
          ':',
          ['get', 'n'],
          ['case', ['==', ['get', 'v'], 1], '!', ''],
        ],
        'icon-size': ['case', ['==', ['get', 'v'], 1], 1.3, 1],
        'icon-allow-overlap': true,
        'icon-anchor': 'bottom',
        'icon-offset': [6, -2],
        'symbol-sort-key': ['get', 'v'],
      },
    },
    {
      id: 'rute-stop',
      type: 'symbol',
      source: 'rute-stop',
      layout: {
        'icon-image': ['concat', 'r', ['get', 'b'], ':', ['get', 'n'], ':', ['get', 's']],
        'icon-size': ['interpolate', ['linear'], ['zoom'], 3, 0.7, 12, 0.9, 16, 1.05],
        'icon-allow-overlap': true,
        'icon-anchor': 'bottom',
        'icon-offset': [6, -2],
        'symbol-sort-key': ['to-number', ['get', 'n']],
      },
    },
  ],
});
