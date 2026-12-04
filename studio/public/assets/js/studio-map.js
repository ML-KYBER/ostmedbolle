import { h } from './dom.js';
import { placeCard } from './place-card.js';

const STYLESHEET = '/assets/map/maplibre-gl.css';
const PIN_ZOOM = 15;
const COPENHAGEN = [
  [12.515, 55.655],
  [12.61, 55.715],
];
const ATTACH_FRAMES = 240;
const GRACE_MS = 1000;
const PIN_FAILED = 'Kortet kan ikke vises her. Skriv bredde og længde i stedet.';
const PREVIEW_FAILED = 'Kortet kan ikke vises her.';
const PIN_HELP = 'Nål. Træk den, eller brug piletasterne for at flytte stedet.';

let sheet = null;
let engine = null;

function loadStylesheet() {
  sheet ??= new Promise((resolve, reject) => {
    const link = h('link', { rel: 'stylesheet', href: STYLESHEET });
    link.addEventListener('load', resolve);
    link.addEventListener('error', () => {
      sheet = null;
      reject(new Error('stil'));
    });
    document.head.append(link);
  });
  return sheet;
}

function loadEngine() {
  engine ??= loadStylesheet()
    .then(() => import('../map/map-engine.js'))
    .catch(error => {
      engine = null;
      throw error;
    });
  return engine;
}

async function attached(node) {
  for (let frame = 0; frame < ATTACH_FRAMES && !node.isConnected; frame += 1) {
    await new Promise(resolve => requestAnimationFrame(resolve));
  }
  return node.isConnected;
}

function dropWhenGone(node, drop) {
  const watcher = new MutationObserver(() => {
    if (node.isConnected) return;
    setTimeout(() => {
      if (node.isConnected) return;
      watcher.disconnect();
      drop();
    }, GRACE_MS);
  });
  watcher.observe(document.body, { childList: true, subtree: true });
}

function credit() {
  return h(
    'p.kortkilde',
    h(
      'a',
      { href: 'https://www.openstreetmap.org/copyright', target: '_blank', rel: 'noopener noreferrer' },
      '© OpenStreetMap',
    ),
    ' Protomaps MapLibre',
  );
}

function frameOf(surface) {
  return h('div.kortramme', surface, credit());
}

export function pinPicker({ lat, lon, onChange }) {
  const surface = h('div.kortflade');
  const note = h('p.kortbesked', { role: 'status' });
  const button = h(
    'button.pin-knap',
    { type: 'button', 'aria-label': PIN_HELP },
    h('img', { src: '/assets/art/bun-1.svg', alt: '' }),
  );
  const node = h(
    'div.pinvaelger',
    { role: 'group', 'aria-label': 'Kort med nål' },
    frameOf(surface),
    note,
  );
  let wanted = { lat, lon };
  let pin = null;
  let map = null;

  node.setPoint = point => {
    wanted = { lat: point.lat, lon: point.lon };
    pin?.move(wanted);
  };
  node.getPoint = () => (pin ? pin.point() : wanted);

  async function start() {
    try {
      const loaded = await loadEngine();
      if (!(await attached(node))) return;
      map = await loaded.createMap(surface, { view: { ...wanted, zoom: PIN_ZOOM } });
      node.map = map;
      pin = loaded.attachPin(map, button, wanted, point => {
        wanted = point;
        onChange?.({ lat: point.lat, lon: point.lon });
      });
      dropWhenGone(node, () => {
        pin.remove();
        map.remove();
      });
      await new Promise(resolve => map.once('load', resolve));
    } catch (error) {
      node.classList.add('uden-kort');
      note.textContent = PIN_FAILED;
    }
  }

  node.ready = start();
  return node;
}

function readPlace(item) {
  let place = item;
  if (typeof item === 'string') {
    try {
      place = JSON.parse(item);
    } catch (error) {
      return null;
    }
  }
  return place && Number.isFinite(place.lat) && Number.isFinite(place.lon) ? place : null;
}

function boundsOf(places) {
  if (!places.length) return COPENHAGEN;
  return [
    [Math.min(...places.map(place => place.lon)), Math.min(...places.map(place => place.lat))],
    [Math.max(...places.map(place => place.lon)), Math.max(...places.map(place => place.lat))],
  ];
}

export function previewMap(root, places) {
  const list = places.map(readPlace).filter(Boolean);
  const surface = h('div.kortflade');
  const card = h('div.forhaandskort-kort', { hidden: true });
  const note = h('p.kortbesked', { role: 'status' });
  const node = h('div.forhaandskort', frameOf(surface), note, card);
  let layers = null;
  let map = null;

  const close = () => {
    card.hidden = true;
    card.replaceChildren();
    layers?.select(-1);
  };
  const open = index => {
    card.replaceChildren(
      h('button.btn.lille', { type: 'button', onclick: close }, 'Luk'),
      placeCard(list[index]),
    );
    card.hidden = false;
    layers?.select(index);
  };

  async function start() {
    try {
      const loaded = await loadEngine();
      if (!(await attached(node))) return;
      map = await loaded.createMap(surface, { bounds: boundsOf(list), places: list });
      node.map = map;
      layers = loaded.attachPlaces(map, open);
      map.on('click', event => {
        const hits = map.queryRenderedFeatures(event.point, { layers: ['boller', 'bunker'] });
        if (!hits.length) close();
      });
      dropWhenGone(node, () => map.remove());
      await new Promise(resolve => map.once('load', resolve));
    } catch (error) {
      node.classList.add('uden-kort');
      note.textContent = PREVIEW_FAILED;
    }
  }

  root.replaceChildren(node);
  node.ready = start();
  return {
    node,
    open,
    close,
    remove() {
      map?.remove();
      node.remove();
    },
  };
}
