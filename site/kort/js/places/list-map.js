import { steder } from '../../../assets/js/places/place-data.js';
import { placePoints } from '../map/points.js';
import { narrowScreen, reducedMotion } from '../core/page.js';
import { clearPadding, fitPadding, map } from '../map/map.js';
import { sheet } from '../core/panel.js';
import { state } from '../core/state.js';
import { boundsOf } from './places.js';

const moveMs = () => (reducedMotion.matches ? 0 : 900);

export const drawVisible = visible =>
  map.getSource('steder')?.setData(
    visible.size === steder.length
      ? placePoints
      : {
          ...placePoints,
          features: placePoints.features.filter(feature => visible.has(feature.properties.i)),
        },
  );

export const centreOnUser = () => {
  const { width } = sheet.getBoundingClientRect();
  const { lon, lat } = state.userPosition;
  map.easeTo({
    center: [lon, lat],
    zoom: Math.max(map.getZoom(), 13.5),
    padding: { top: 0, bottom: 0, left: narrowScreen.matches ? 0 : width + 24, right: 0 },
    duration: moveMs(),
  });
};

export const framePlaces = places => {
  const { width } = sheet.getBoundingClientRect();
  const padding = fitPadding();
  if (!narrowScreen.matches) padding.left = width + 48;
  clearPadding();
  map.fitBounds(boundsOf(places), { padding, maxZoom: 15, duration: moveMs() });
};
