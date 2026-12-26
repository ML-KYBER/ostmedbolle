import { make } from '../../../assets/js/core/elements.js';
import { easeOut } from '../../../assets/js/core/easing.js';
import { steder } from '../../../assets/js/places/place-data.js';
import { Map as MapLibreMap, Marker } from '../../lib/maplibre-gl.mjs';
import {
  hasMap,
  isDarkMode,
  narrowScreen,
  query,
  reducedMotion,
  rootElement,
} from '../core/page.js';
import { COPENHAGEN_BOUNDS } from '../places/places.js';
import { actions } from '../core/state.js';
import { buildMapStyle } from './style.js';
import { PIXEL_RATIO } from './canvas.js';
import { createMarkerImage } from './images.js';
import { createStillMap } from './still-map.js';

const credits = query('.kredit');
const creditsToggle = query('.kredit .info');
const creditsSources = query('#kilder');

export let map = null;
let userMarker = null;

export const fitPadding = () =>
  narrowScreen.matches
    ? { top: 90, bottom: 110, left: 30, right: 30 }
    : { top: 110, bottom: 100, left: 60, right: 60 };

const drawMap = () => {
  try {
    return new MapLibreMap({
      container: 'kort',
      style: buildMapStyle(isDarkMode() ? 'nat' : 'dag'),
      bounds: COPENHAGEN_BOUNDS,
      fitBoundsOptions: { padding: fitPadding() },
      attributionControl: false,
      dragRotate: false,
      pitchWithRotate: false,
      touchPitch: false,
      maxPitch: 0,
      minZoom: -1,
      maxZoom: 18,
      renderWorldCopies: false,
      locale: {
        'Map.Title': 'Bollekortet',
        'ScrollZoomBlocker.CtrlMessage': 'Hold Ctrl nede og scroll for at zoome',
        'ScrollZoomBlocker.CmdMessage': 'Hold ⌘ nede og scroll for at zoome',
        'TouchPanBlocker.Message': 'Brug to fingre til at flytte kortet',
      },
    });
  } catch (error) {
    if (error.name !== 'GPUInitializationError') console.error(error);
    return null;
  }
};

export const createMap = () => {
  map = drawMap();
  if (!map) {
    map = createStillMap();
    rootElement.classList.add('uden-kort');
    return;
  }
  map.touchZoomRotate.disableRotation();
  map.keyboard.disableRotation();
  map.setMissingStyleImageResolver(id => {
    if (map.hasImage(id)) return;
    const image = createMarkerImage(id);
    if (image) map.addImage(id, image, { pixelRatio: PIXEL_RATIO });
  });
};

export const clearPadding = () => {
  const container = map.getContainer();
  map.jumpTo({
    center: map.unproject([container.clientWidth / 2, container.clientHeight / 2]),
    padding: { top: 0, bottom: 0, left: 0, right: 0 },
  });
};

export const showUserMarker = ({ lat, lon }) => {
  if (!hasMap()) return;
  userMarker ??= new Marker({ element: make('div', 'mig') });
  userMarker.setLngLat([lon, lat]).addTo(map);
};

export const hideUserMarker = () => userMarker?.remove();

let pulseFrame = 0;

const pulseSelected = () => {
  const begin = performance.now();
  const length = 1700;
  const step = now => {
    const t = Math.min(1, (now - begin) / length);
    const wave = (t * 2) % 1;
    const grown = easeOut(wave);
    map.setPaintProperty('valgt-puls', 'circle-radius', 12 + grown * 30);
    map.setPaintProperty('valgt-puls', 'circle-stroke-opacity', t < 1 ? 0.9 * (1 - grown) : 0);
    if (t < 1) pulseFrame = requestAnimationFrame(step);
  };
  pulseFrame = requestAnimationFrame(step);
};

export const highlightPlace = (index, station = steder[index]?.st?.[0] ?? -1) => {
  map.setFilter('valgt', ['==', ['get', 'i'], index]);
  map.setFilter('valgt-puls', ['==', ['get', 'i'], index]);
  cancelAnimationFrame(pulseFrame);
  map.off('moveend', pulseSelected);
  map.setPaintProperty('valgt-puls', 'circle-stroke-opacity', 0);
  if (index >= 0 && !reducedMotion.matches)
    pulseFrame = requestAnimationFrame(() =>
      map.isMoving() ? map.once('moveend', pulseSelected) : pulseSelected(),
    );
  map.setFilter('boller', ['all', ['!', ['has', 'point_count']], ['!=', ['get', 'i'], index]]);
  map.setFilter('valgt-st', ['==', ['get', 'j'], station]);
  map.setFilter('stationer', ['!=', ['get', 'j'], station]);
};

export const setupMapInteractions = () => {
  map.on('click', 'boller', e => {
    const feature = e.features[0];
    if (feature) actions.openPlace(feature.properties.i);
  });
  map.on('click', 'bunker', async e => {
    const feature = e.features[0];
    const zoom = await map
      .getSource('steder')
      .getClusterExpansionZoom(feature.properties.cluster_id);
    map.easeTo({
      center: feature.geometry.coordinates,
      zoom: Math.min(zoom + 0.3, 16),
      duration: reducedMotion.matches ? 0 : 600,
    });
  });
  map.on('click', 'spoeg', e => {
    const feature = e.features[0];
    if (feature) actions.openCandidate(feature.properties.s, 'ease');
  });
  map.on('click', e => {
    const hits = map.queryRenderedFeatures(e.point, {
      layers: ['boller', 'bunker', 'valgt', 'spoeg', 'flere', 'flere-valgt'],
    });
    if (!hits.length) actions.closePanel();
  });
  for (const layer of ['boller', 'bunker', 'spoeg', 'flere']) {
    map.on('mouseenter', layer, () => {
      map.getCanvas().style.cursor = 'pointer';
    });
    map.on('mouseleave', layer, () => {
      map.getCanvas().style.cursor = '';
    });
  }
};

export const setupMapButtons = () => {
  query('#ind').addEventListener('click', () => map.zoomIn());
  query('#ud').addEventListener('click', () => map.zoomOut());
};

export const showPlaceCount = () => {
  const reviews = steder.reduce((count, place) => count + place.besog.length, 0);
  query('.tal').textContent = `${steder.length} steder, ${reviews} anmeldelser`;
};

export const setCreditsOpen = open => {
  credits.classList.toggle('lukket', !open);
  creditsToggle.setAttribute('aria-expanded', String(open));
  creditsSources.inert = !open;
};

let creditsTimer = 0;

export const startCreditsTimer = () => {
  clearTimeout(creditsTimer);
  creditsTimer = setTimeout(() => setCreditsOpen(false), 5000);
  map.once('movestart', () => {
    clearTimeout(creditsTimer);
    setCreditsOpen(false);
  });
};

export const setupCredits = () => {
  creditsToggle.addEventListener('click', () =>
    setCreditsOpen(credits.classList.contains('lukket')),
  );
};
