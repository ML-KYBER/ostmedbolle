import { lag as baseLayers } from '../stil.js?v=2';
import { punkter, stationer } from '../steder.js?v=6';

export const EMPTY_COLLECTION = { type: 'FeatureCollection', features: [] };

const PLACE_PIN_IMAGE = [
  'concat',
  'p',
  ['get', 'b'],
  ':',
  ['get', 's'],
  ['case', ['has', 'f'], '*', ''],
];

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

export const themeLayers = theme => [...baseLayers[theme], ...stationLayers(theme)];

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
  },
  layers: [
    ...themeLayers(theme),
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
      id: 'valgt',
      type: 'symbol',
      source: 'steder',
      filter: ['==', ['get', 'i'], -1],
      layout: {
        'icon-image': PLACE_PIN_IMAGE,
        'icon-size': 1.35,
        'icon-allow-overlap': true,
        'icon-anchor': 'bottom',
        'icon-offset': [6, -2],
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
  ],
});
