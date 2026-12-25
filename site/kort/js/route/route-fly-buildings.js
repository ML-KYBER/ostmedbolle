import { map } from '../map/map.js';
import { isDarkMode } from '../core/helpers.js';

const BUILDING_LAYERS = ['flyv-huse', 'flyv-huskant'];

export const addBuildings = () => {
  if (!map.getSource('detalje') || map.getLayer(BUILDING_LAYERS[0])) return;
  const night = isDarkMode();
  const before = map.getLayer('rute-kant') ? 'rute-kant' : undefined;
  map.addLayer(
    {
      id: BUILDING_LAYERS[0],
      type: 'fill-extrusion',
      source: 'detalje',
      'source-layer': 'buildings',
      filter: ['==', 'kind', 'building'],
      paint: {
        'fill-extrusion-color': night ? '#232D50' : '#EFE3CF',
        'fill-extrusion-height': ['coalesce', ['get', 'height'], 12],
        'fill-extrusion-base': ['coalesce', ['get', 'min_height'], 0],
        'fill-extrusion-opacity': 0.62,
      },
    },
    before,
  );
  map.addLayer(
    {
      id: BUILDING_LAYERS[1],
      type: 'line',
      source: 'detalje',
      'source-layer': 'buildings',
      filter: ['==', 'kind', 'building'],
      paint: {
        'line-color': night ? '#A3ABCF' : '#2B1D14',
        'line-opacity': 0.3,
        'line-width': 0.8,
      },
    },
    before,
  );
};

export const removeBuildings = () => {
  for (const id of BUILDING_LAYERS) if (map.getLayer(id)) map.removeLayer(id);
};
