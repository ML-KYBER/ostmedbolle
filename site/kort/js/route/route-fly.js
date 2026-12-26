import { storage } from '../../../assets/js/core/storage.js';
import { map } from '../map/map.js';
import { actions, state } from '../core/state.js';
import { sheet, sheetLeaveMs, updateToolbarButtons } from '../core/panel.js';
import { STEP, buildTrack, turnToward } from './route-fly-track.js';
import { addBuildings, removeBuildings } from './route-fly-buildings.js';
import { lineBounds } from './route-map.js';
import { buildBar, showControls, showEnd, showStop } from './route-fly-bar.js';
import { narrowScreen, reducedMotion, rootElement } from '../core/helpers.js';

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

let flight = null;
let installed = false;

const barHeight = () => (narrowScreen.matches ? 190 : 120);

const cameraPadding = () => ({
  top: Math.round(innerHeight * 0.28 + barHeight()),
  bottom: barHeight(),
  left: 0,
  right: 0,
});

const fitPadding = () => ({ top: 110, bottom: barHeight() + 40, left: 40, right: 40 });

const placeCamera = trip =>
  map.jumpTo({
    center: trip.track.at(trip.distance),
    bearing: trip.bearing,
    pitch: PITCH,
    zoom: ZOOM,
    padding: trip.padding,
  });

const stillStep = (trip, stopIndex) => {
  const stops = trip.track.stops;
  if (stopIndex === 0) {
    map.jumpTo({
      center: trip.track.at(stops[0]),
      zoom: 16,
      pitch: 0,
      bearing: 0,
      padding: fitPadding(),
    });
    return;
  }
  const points = [];
  for (let d = stops[stopIndex - 1]; d < stops[stopIndex]; d += STEP) points.push(trip.track.at(d));
  points.push(trip.track.at(stops[stopIndex]));
  map.fitBounds(lineBounds(points), {
    padding: fitPadding(),
    absolutePadding: true,
    maxZoom: 17,
    duration: 0,
    pitch: 0,
    bearing: 0,
  });
};

const arrive = (trip, stopIndex) => {
  trip.phase = 'hold';
  trip.stopIndex = stopIndex;
  trip.until = performance.now() + (trip.still ? STILL_MS : HOLD_MS);
  showStop(trip, stopIndex);
  if (trip.still) {
    stillStep(trip, stopIndex);
    trip.timer = setTimeout(() => leave(trip), STILL_MS);
  }
};

const leave = trip => {
  if (flight !== trip || trip.ending) return;
  clearTimeout(trip.timer);
  if (trip.stopIndex >= trip.data.stops.length - 1) {
    trip.phase = 'end';
    cancelAnimationFrame(trip.frame);
    showEnd(trip);
    return;
  }
  trip.target = trip.stopIndex + 1;
  showStop(trip, trip.target, !trip.still);
  if (trip.still) return arrive(trip, trip.target);
  trip.phase = 'move';
  trip.legStart = trip.track.stops[trip.stopIndex];
  trip.legEnd = trip.track.stops[trip.target];
  trip.distance = trip.legStart;
};

const skip = trip => {
  if (trip.phase === 'move') {
    trip.distance = trip.legEnd;
    placeCamera(trip);
    arrive(trip, trip.target);
  } else if (trip.phase === 'intro') {
    arrive(trip, 0);
    if (!trip.still) placeCamera(trip);
    leave(trip);
  } else if (trip.phase === 'hold') leave(trip);
};

const frame = now => {
  const trip = flight;
  if (!trip || trip.ending) return;
  trip.frame = requestAnimationFrame(frame);
  const dt = Math.min(0.1, (now - trip.last) / 1000);
  trip.last = now;
  if (trip.phase === 'hold') {
    if (now >= trip.until) leave(trip);
    return;
  }
  if (trip.phase !== 'move') return;
  const toGo = Math.min(trip.distance - trip.legStart, trip.legEnd - trip.distance);
  const factor = Math.max(MIN_SPEED, Math.min(1, toGo / EASE_ZONE));
  const moved = Math.min(trip.legEnd - trip.distance, SPEED * trip.tempo * factor * dt);
  trip.distance += moved;
  const aim = trip.track.bearing(trip.distance);
  if (aim != null) trip.bearing = turnToward(trip.bearing, aim, 1 - Math.exp(-moved / TURN));
  placeCamera(trip);
  if (trip.distance >= trip.legEnd) arrive(trip, trip.target);
};

const block = e => e.stopPropagation();

const run = trip => {
  cancelAnimationFrame(trip.frame);
  trip.last = performance.now();
  trip.frame = requestAnimationFrame(frame);
};

const begin = trip => {
  run(trip);
  const first = trip.track.stops[0];
  trip.phase = 'intro';
  trip.distance = first;
  trip.stopIndex = 0;
  trip.bearing = trip.track.bearing(first) ?? trip.bearing ?? 0;
  showControls(trip);
  showStop(trip, 0);
  if (trip.still) return arrive(trip, 0);
  const arrived = () => {
    if (flight === trip && !trip.ending && trip.phase === 'intro') arrive(trip, 0);
  };
  map.easeTo({
    center: trip.track.at(first),
    zoom: ZOOM,
    pitch: PITCH,
    bearing: trip.bearing,
    padding: trip.padding,
    duration: INTRO_MS,
  });
  map.once('moveend', arrived);
};

const finish = (trip, restore) => {
  if (trip.finished) return;
  trip.finished = true;
  map.setMaxPitch(0);
  if (flight === trip) flight = null;
  if (!restore) return;
  state.view = 'rute';
  actions.openRoute(trip.keyboard);
};

const end = restore => {
  const trip = flight;
  if (!trip || trip.ending) return;
  trip.ending = true;
  cancelAnimationFrame(trip.frame);
  clearTimeout(trip.timer);
  trip.ui.bar.remove();
  rootElement.classList.remove('flyv-paa');
  for (const type of BLOCKED) map.getContainer().removeEventListener(type, block, true);
  removeBuildings();
  const done = () => finish(trip, restore);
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
  const trip = {
    data,
    track: buildTrack(
      data.coordinates,
      data.stops.map(stop => stop.at),
    ),
    tempo: Math.max(1, Number(storage.read(TEMPO_KEY)) || 1),
    still: reducedMotion.matches,
    padding: cameraPadding(),
    keyboard: fromKeyboard,
    bearing: 0,
    ending: false,
  };
  flight = trip;
  state.view = 'flyv';
  updateToolbarButtons();
  sheet.classList.remove('ind');
  setTimeout(
    () => {
      if (state.view === 'flyv') sheet.hidden = true;
    },
    reducedMotion.matches ? 0 : sheetLeaveMs(),
  );
  rootElement.classList.add('flyv-paa');
  for (const type of BLOCKED) map.getContainer().addEventListener(type, block, true);
  buildBar(trip, { skip, end, begin });
  if (!trip.still) {
    map.setMaxPitch(PITCH + 10);
    addBuildings();
  }
  if (fromKeyboard) trip.ui.next.focus({ preventScroll: true });
  begin(trip);
};
