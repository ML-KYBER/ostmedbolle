import { lag } from './stil.js';

const PLACE_PIN_IMAGE = ['concat', 'p', ['get', 'b'], ':', ['get', 's']];
const EMPTY = { type: 'FeatureCollection', features: [] };

function tileSource(name, minzoom, maxzoom) {
  return { type: 'vector', tiles: [`pmt://${name}/{z}/{x}/{y}`], minzoom, maxzoom };
}

export function placePoints(places) {
  return {
    type: 'FeatureCollection',
    features: places.map((place, index) => {
      const score = place.besog?.[0]?.bmo;
      const hasScore = typeof score === 'number';
      const properties = {
        i: index,
        b: Math.min(6, Math.max(1, Math.round(place.bun ?? 1))),
        n: hasScore ? score : -1,
        s: hasScore ? score.toFixed(1).replace('.', ',') : '',
      };
      if (place.lukket) properties.l = 1;
      return {
        type: 'Feature',
        id: index,
        geometry: { type: 'Point', coordinates: [place.lon, place.lat] },
        properties,
      };
    }),
  };
}

function placeLayers() {
  return [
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
  ];
}

function plainFonts(layers) {
  return layers.map(layer => {
    const fonts = layer.layout?.['text-font'];
    if (!fonts) return layer;
    return {
      ...layer,
      layout: { ...layer.layout, 'text-font': fonts.map(name => name.replaceAll(' ', '-')) },
    };
  });
}

export function buildMapStyle(theme, places) {
  const sources = {
    verden: tileSource('verden', 0, 5),
    region: tileSource('region', 6, 10),
    detalje: tileSource('detalje', 11, 14),
  };
  if (places) {
    sources.steder = {
      type: 'geojson',
      data: places.length ? placePoints(places) : EMPTY,
      cluster: true,
      clusterRadius: 42,
      clusterMaxZoom: 13,
    };
  }
  return {
    version: 8,
    glyphs: `${location.origin}/assets/map/fonts/{fontstack}/{range}.pbf`,
    sources,
    layers: [...plainFonts(lag[theme]), ...(places ? placeLayers() : [])],
  };
}
