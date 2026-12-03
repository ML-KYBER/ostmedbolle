import { Map as MapLibreMap } from '../lib/maplibre-gl.mjs';
import { steder } from '../steder.js?v=6';
import { buildMapStyle } from './map-style.js';
import { PIXEL_RATIO, createMarkerImage } from './map-images.js';
import { COPENHAGEN_BOUNDS, boundsOf } from './places.js';
import { actions } from './state.js';
import { isDarkMode, narrowScreen, query, reducedMotion } from './helpers.js';

const ALL_PLACES_BOUNDS = boundsOf(steder);
const credits = query('.kredit');
const creditsToggle = query('.kredit .info');
const worldButton = query('#verden');

export let map = null;

export const fitPadding = () =>
  narrowScreen.matches
    ? { top: 90, bottom: 110, left: 30, right: 30 }
    : { top: 110, bottom: 100, left: 60, right: 60 };

export const createMap = () => {
  map = new MapLibreMap({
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

export const highlightPlace = index => {
  const station = index >= 0 && steder[index].st ? steder[index].st[0] : -1;
  map.setFilter('valgt', ['==', ['get', 'i'], index]);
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
      layers: ['boller', 'bunker', 'valgt', 'spoeg'],
    });
    if (!hits.length) actions.closePanel();
  });
  for (const layer of ['boller', 'bunker', 'spoeg']) {
    map.on('mouseenter', layer, () => {
      map.getCanvas().style.cursor = 'pointer';
    });
    map.on('mouseleave', layer, () => {
      map.getCanvas().style.cursor = '';
    });
  }
};

const toggleWorldView = () => {
  const showWorld = worldButton.getAttribute('aria-pressed') !== 'true';
  worldButton.setAttribute('aria-pressed', String(showWorld));
  worldButton.setAttribute('aria-label', showWorld ? 'København' : 'Hele verden');
  actions.closePanel();
  clearPadding();
  map.fitBounds(showWorld ? ALL_PLACES_BOUNDS : COPENHAGEN_BOUNDS, {
    padding: fitPadding(),
    duration: reducedMotion.matches ? 0 : 1600,
  });
};

export const setupMapButtons = () => {
  query('#ind').addEventListener('click', () => map.zoomIn());
  query('#ud').addEventListener('click', () => map.zoomOut());
  worldButton.addEventListener('click', toggleWorldView);
};

export const showPlaceCount = () => {
  const reviews = steder.reduce((count, place) => count + place.besog.length, 0);
  query('.tal').textContent = `${steder.length} steder, ${reviews} anmeldelser`;
};

export const setCreditsOpen = open => {
  credits.classList.toggle('lukket', !open);
  creditsToggle.setAttribute('aria-expanded', String(open));
};

export const startCreditsTimer = () => {
  const timer = setTimeout(() => setCreditsOpen(false), 5000);
  map.once('movestart', () => {
    clearTimeout(timer);
    setCreditsOpen(false);
  });
};

export const setupCredits = () => {
  creditsToggle.addEventListener('click', () =>
    setCreditsOpen(credits.classList.contains('lukket')),
  );
};
