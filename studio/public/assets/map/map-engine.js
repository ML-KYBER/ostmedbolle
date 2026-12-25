import { Map as MapLibreMap, setTrustedTypesPolicy } from './maplibre-gl.mjs';
import { scriptUrl } from '../js/core/dom.js';
import { registerPmtilesProtocol } from './pmtiles-protocol.js';
import { PIXEL_RATIO } from './map-textures.js';
import { createMarkerImage, loadMarkerAssets } from './map-pins.js';
import { buildMapStyle } from './map-style.js';

export { attachPin } from './pin-marker.js';
export { attachPlaces } from './place-layers.js';

let prepared = false;

function prepare() {
  if (prepared) return;
  prepared = true;
  if (window.trustedTypes) {
    setTrustedTypesPolicy({
      createScriptURL: url => scriptUrl(url),
      createHTML: () => {
        throw new TypeError('blokeret');
      },
    });
  }
  registerPmtilesProtocol();
}

export async function createMap(container, { view, bounds, places }) {
  prepare();
  await loadMarkerAssets();
  const dark = document.documentElement.classList.contains('dark');
  const options = {
    container,
    style: buildMapStyle(dark ? 'nat' : 'dag', places),
    attributionControl: false,
    dragRotate: false,
    pitchWithRotate: false,
    touchPitch: false,
    maxPitch: 0,
    minZoom: 8,
    maxZoom: 18,
    renderWorldCopies: false,
  };
  if (bounds) {
    options.bounds = bounds;
    options.fitBoundsOptions = { padding: 48, maxZoom: 15 };
  } else {
    options.center = [view.lon, view.lat];
    options.zoom = view.zoom;
  }
  const map = new MapLibreMap(options);
  map.touchZoomRotate.disableRotation();
  map.keyboard.disableRotation();
  map.setMissingStyleImageResolver(id => {
    if (map.hasImage(id)) return;
    const image = createMarkerImage(id);
    if (image) map.addImage(id, image, { pixelRatio: PIXEL_RATIO });
  });
  return map;
}
