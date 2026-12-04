import { Marker } from './maplibre-gl.mjs';
import { reducedMotion } from './motion.js';

const STEP = 4;
const FAST_STEP = 20;
const REST_MS = 500;
const EDGE = 28;
const GLIDE_MS = 450;
const ZOOM_MS = 250;
const ZOOMS = { '+': 1, '=': 1, '-': -1, _: -1 };
const ARROWS = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};

const rounded = ({ lat, lon }) => ({
  lat: Number(lat.toFixed(6)),
  lon: Number(lon.toFixed(6)),
});

export function attachPin(map, button, start, onChange) {
  const marker = new Marker({ element: button, anchor: 'center' });
  let current = { lat: start.lat, lon: start.lon };
  let dragging = false;
  let grab = [0, 0];
  let timer = null;
  marker.setLngLat([current.lon, current.lat]).addTo(map);

  const place = lngLat => {
    current = { lat: lngLat.lat, lon: lngLat.lng };
    marker.setLngLat(lngLat);
  };
  const settle = () => {
    clearTimeout(timer);
    timer = null;
    onChange(rounded(current));
  };
  const rest = () => {
    clearTimeout(timer);
    timer = setTimeout(settle, REST_MS);
  };
  const inView = () => {
    const at = map.project([current.lon, current.lat]);
    const { clientWidth, clientHeight } = map.getContainer();
    return at.x > EDGE && at.y > EDGE && at.x < clientWidth - EDGE && at.y < clientHeight - EDGE;
  };
  const reveal = () => {
    if (inView()) return;
    const target = { center: [current.lon, current.lat] };
    if (reducedMotion()) map.jumpTo(target);
    else map.easeTo({ ...target, duration: GLIDE_MS });
  };
  const pointer = event => {
    const box = map.getCanvasContainer().getBoundingClientRect();
    return [event.clientX - box.left, event.clientY - box.top];
  };

  for (const name of ['mousedown', 'touchstart', 'dblclick', 'click']) {
    button.addEventListener(name, event => event.stopPropagation());
  }
  button.addEventListener('pointerdown', event => {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    event.stopPropagation();
    dragging = true;
    button.setPointerCapture(event.pointerId);
    button.classList.add('flytter');
    const at = map.project([current.lon, current.lat]);
    const [x, y] = pointer(event);
    grab = [x - at.x, y - at.y];
  });
  button.addEventListener('pointermove', event => {
    if (!dragging) return;
    const [x, y] = pointer(event);
    place(map.unproject([x - grab[0], y - grab[1]]));
  });
  const release = event => {
    if (!dragging) return;
    dragging = false;
    button.classList.remove('flytter');
    if (button.hasPointerCapture(event.pointerId)) button.releasePointerCapture(event.pointerId);
    settle();
  };
  button.addEventListener('pointerup', release);
  button.addEventListener('pointercancel', release);
  button.addEventListener('keydown', event => {
    const zoom = ZOOMS[event.key];
    if (zoom) {
      event.preventDefault();
      event.stopPropagation();
      map.zoomTo(map.getZoom() + zoom, {
        around: [current.lon, current.lat],
        duration: reducedMotion() ? 0 : ZOOM_MS,
      });
      return;
    }
    const arrow = ARROWS[event.key];
    if (!arrow) return;
    event.preventDefault();
    event.stopPropagation();
    const size = event.shiftKey ? FAST_STEP : STEP;
    const at = map.project([current.lon, current.lat]);
    place(map.unproject([at.x + arrow[0] * size, at.y + arrow[1] * size]));
    reveal();
    rest();
  });

  return {
    move(point) {
      if (dragging || !Number.isFinite(point?.lat) || !Number.isFinite(point?.lon)) return;
      clearTimeout(timer);
      timer = null;
      place({ lat: point.lat, lng: point.lon });
      reveal();
    },
    point: () => rounded(current),
    remove() {
      clearTimeout(timer);
      marker.remove();
    },
  };
}
