import { reducedMotion } from './motion.js';

const CLUSTER_MS = 600;

export function attachPlaces(map, onOpen) {
  map.on('click', 'boller', event => {
    const feature = event.features[0];
    if (feature) onOpen(feature.properties.i);
  });
  map.on('click', 'bunker', async event => {
    const feature = event.features[0];
    const zoom = await map
      .getSource('steder')
      .getClusterExpansionZoom(feature.properties.cluster_id);
    map.easeTo({
      center: feature.geometry.coordinates,
      zoom: Math.min(zoom + 0.3, 16),
      duration: reducedMotion() ? 0 : CLUSTER_MS,
    });
  });
  for (const layer of ['boller', 'bunker']) {
    map.on('mouseenter', layer, () => {
      map.getCanvas().style.setProperty('cursor', 'pointer');
    });
    map.on('mouseleave', layer, () => {
      map.getCanvas().style.removeProperty('cursor');
    });
  }
  return {
    select(index) {
      map.setFilter('valgt', ['==', ['get', 'i'], index]);
      map.setFilter('boller', ['all', ['!', ['has', 'point_count']], ['!=', ['get', 'i'], index]]);
    },
  };
}
