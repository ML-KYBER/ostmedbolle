import { map } from '../map/map.js';
import { actions, state } from '../core/state.js';
import { sheet, updateToolbarButtons } from '../core/panel.js';
import { STEP, buildTrack, turnToward } from './route-fly-track.js';
import { addBuildings, removeBuildings } from './route-fly-buildings.js';
import { buildBar, showControls, showEnd, showStop } from './route-fly-bar.js';
import { narrowScreen, readStored, reducedMotion, rootElement } from '../core/helpers.js';

const TEMPO_KEY = 'bmo-flyv-tempo';
const SPEED = 25;
const PITCH = 58;
const ZOOM = 16.5;
const HOLD_MS = 2500;
const STILL_MS = 2000;
const INTRO_MS = 1800;
const TURN = 40;
const EASE_ZONE = 70;
const MIN_SPEED = 0.2;
const BLOCKED = [
  'mousedown',
  'touchstart',
  'wheel',
  'dblclick',
  'click',
  'contextmenu',
  'keydown',
  'keyup',
];

let flight = null,
  installed = false;

const barHeight = () => (narrowScreen.matches ? 190 : 120);

const cameraPadding = () => ({
  top: Math.round(innerHeight * 0.28 + barHeight()),
  bottom: barHeight(),
  left: 0,
  right: 0,
});

const fitPadding = () => ({ top: 110, bottom: barHeight() + 40, left: 40, right: 40 });

const placeCamera = f =>
  map.jumpTo({
    center: f.track.at(f.d),
    bearing: f.bearing,
    pitch: PITCH,
    zoom: ZOOM,
    padding: f.padding,
  });

const stillStep = (f, k) => {
  const stops = f.track.stops;
  if (k === 0) {
    map.jumpTo({
      center: f.track.at(stops[0]),
      zoom: 16,
      pitch: 0,
      bearing: 0,
      padding: fitPadding(),
    });
    return;
  }
  const points = [];
  for (let d = stops[k - 1]; d < stops[k]; d += STEP) points.push(f.track.at(d));
  points.push(f.track.at(stops[k]));
  const lons = points.map(p => p[0]),
    lats = points.map(p => p[1]);
  map.fitBounds(
    [
      [Math.min(...lons), Math.min(...lats)],
      [Math.max(...lons), Math.max(...lats)],
    ],
    {
      padding: fitPadding(),
      absolutePadding: true,
      maxZoom: 17,
      duration: 0,
      pitch: 0,
      bearing: 0,
    },
  );
};

const arrive = (f, k) => {
  f.phase = 'hold';
  f.k = k;
  f.until = performance.now() + (f.still ? STILL_MS : HOLD_MS);
  showStop(f, k);
  if (f.still) {
    stillStep(f, k);
    f.timer = setTimeout(() => leave(f), STILL_MS);
  }
};

const leave = f => {
  if (flight !== f || f.ending) return;
  clearTimeout(f.timer);
  if (f.k >= f.data.stops.length - 1) {
    f.phase = 'end';
    cancelAnimationFrame(f.frame);
    showEnd(f);
    return;
  }
  f.target = f.k + 1;
  showStop(f, f.target, !f.still);
  if (f.still) return arrive(f, f.target);
  f.phase = 'move';
  f.legStart = f.track.stops[f.k];
  f.legEnd = f.track.stops[f.target];
  f.d = f.legStart;
};

const skip = f => {
  if (f.phase === 'move') {
    f.d = f.legEnd;
    placeCamera(f);
    arrive(f, f.target);
  } else if (f.phase === 'intro') {
    arrive(f, 0);
    if (!f.still) placeCamera(f);
    leave(f);
  } else if (f.phase === 'hold') leave(f);
};

const frame = now => {
  const f = flight;
  if (!f || f.ending) return;
  f.frame = requestAnimationFrame(frame);
  const dt = Math.min(0.1, (now - f.last) / 1000);
  f.last = now;
  if (f.phase === 'hold') {
    if (now >= f.until) leave(f);
    return;
  }
  if (f.phase !== 'move') return;
  const toGo = Math.min(f.d - f.legStart, f.legEnd - f.d);
  const factor = Math.max(MIN_SPEED, Math.min(1, toGo / EASE_ZONE));
  const moved = Math.min(f.legEnd - f.d, SPEED * f.tempo * factor * dt);
  f.d += moved;
  const aim = f.track.bearing(f.d);
  if (aim != null) f.bearing = turnToward(f.bearing, aim, 1 - Math.exp(-moved / TURN));
  placeCamera(f);
  if (f.d >= f.legEnd) arrive(f, f.target);
};

const block = e => e.stopPropagation();

const run = f => {
  cancelAnimationFrame(f.frame);
  f.last = performance.now();
  f.frame = requestAnimationFrame(frame);
};

const begin = f => {
  run(f);
  const first = f.track.stops[0];
  f.phase = 'intro';
  f.d = first;
  f.k = 0;
  f.bearing = f.track.bearing(first) ?? f.bearing ?? 0;
  showControls(f);
  showStop(f, 0);
  if (f.still) return arrive(f, 0);
  const arrived = () => {
    if (flight === f && !f.ending && f.phase === 'intro') arrive(f, 0);
  };
  map.easeTo({
    center: f.track.at(first),
    zoom: ZOOM,
    pitch: PITCH,
    bearing: f.bearing,
    padding: f.padding,
    duration: INTRO_MS,
  });
  map.once('moveend', arrived);
};

const finish = (f, restore) => {
  if (f.finished) return;
  f.finished = true;
  map.setMaxPitch(0);
  if (flight === f) flight = null;
  if (!restore) return;
  state.view = 'rute';
  actions.openRoute(f.keyboard);
};

const end = restore => {
  const f = flight;
  if (!f || f.ending) return;
  f.ending = true;
  cancelAnimationFrame(f.frame);
  clearTimeout(f.timer);
  f.ui.bar.remove();
  rootElement.classList.remove('flyv-paa');
  for (const type of BLOCKED) map.getContainer().removeEventListener(type, block, true);
  removeBuildings();
  const done = () => finish(f, restore);
  map.once('moveend', done);
  setTimeout(done, 900);
  map.easeTo({
    pitch: 0,
    bearing: 0,
    padding: { top: 0, bottom: 0, left: 0, right: 0 },
    duration: reducedMotion.matches ? 0 : 500,
  });
};

const install = () => {
  if (installed) return;
  installed = true;
  const previous = actions.routeViewChanged;
  actions.routeViewChanged = () => {
    previous?.();
    if (flight && !flight.ending && state.view !== 'flyv') end(false);
  };
  addEventListener(
    'keydown',
    e => {
      if (e.key !== 'Escape' || state.view !== 'flyv') return;
      e.stopPropagation();
      end(true);
    },
    true,
  );
};

export const startFlight = (data, fromKeyboard) => {
  if (flight || data.stops.length < 2 || data.coordinates.length < 2) return;
  install();
  const f = {
    data,
    track: buildTrack(
      data.coordinates,
      data.stops.map(stop => stop.at),
    ),
    tempo: Math.max(1, Number(readStored(TEMPO_KEY)) || 1),
    still: reducedMotion.matches,
    padding: cameraPadding(),
    keyboard: fromKeyboard,
    bearing: 0,
    ending: false,
  };
  flight = f;
  state.view = 'flyv';
  updateToolbarButtons();
  sheet.classList.remove('ind');
  setTimeout(
    () => {
      if (state.view === 'flyv') sheet.hidden = true;
    },
    reducedMotion.matches ? 0 : narrowScreen.matches ? 560 : 320,
  );
  rootElement.classList.add('flyv-paa');
  for (const type of BLOCKED) map.getContainer().addEventListener(type, block, true);
  buildBar(f, { skip, end, begin });
  if (!f.still) {
    map.setMaxPitch(PITCH + 10);
    addBuildings();
  }
  if (fromKeyboard) f.ui.next.focus({ preventScroll: true });
  begin(f);
};
