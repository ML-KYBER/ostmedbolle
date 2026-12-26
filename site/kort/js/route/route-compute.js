import { steder, stationer } from '../../../assets/js/places/place-data.js';
import { openingStatus } from '../../../assets/js/places/opening-hours.js';
import { showUserMarker } from '../map/map.js';
import { trustedWorkerUrl } from '../map/trusted-types.js';
import { setAddress } from '../core/panel.js';
import { PLACE_SLUGS } from '../places/places.js';
import { state } from '../core/state.js';
import { finePointer, isAppleDevice } from '../core/page.js';
import { appleSupportsStops, bestOrder, handoffLinks, schedule } from './route-plan.js';
import { inArea, rememberPlanKey, route, routeHash, saveRoute } from './route-state.js';
import { startTime } from './route-times.js';

const waiting = new Map();
let worker = null;
let nextRequest = 1;
let latestRun = 0;

const startWorker = () => {
  const url = trustedWorkerUrl(new URL('./route-worker.js', import.meta.url).href);
  worker = new Worker(url, { type: 'module' });
  worker.onmessage = ({ data }) => {
    const request = waiting.get(data.id);
    waiting.delete(data.id);
    if (data.error) request?.reject(new Error(data.error));
    else request?.resolve(data);
  };
  worker.onerror = () => {
    for (const request of waiting.values()) request.reject(new Error('worker'));
    waiting.clear();
    worker = null;
  };
};

export const askWorker = points =>
  new Promise((resolve, reject) => {
    if (!worker) startWorker();
    const id = nextRequest++;
    waiting.set(id, { resolve, reject });
    worker.postMessage({ id, type: 'route', points });
  });

export const locate = () =>
  new Promise((resolve, reject) => {
    if (state.userPosition) return resolve(state.userPosition);
    if (route.position) return resolve(route.position);
    if (!navigator.geolocation) return reject(new Error('geolocation'));
    navigator.geolocation.getCurrentPosition(
      position => {
        route.position = { lat: position.coords.latitude, lon: position.coords.longitude };
        showUserMarker(route.position);
        resolve(route.position);
      },
      reject,
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 },
    );
  });

const stopEntries = () =>
  route.stops.map(slug => {
    const index = PLACE_SLUGS.indexOf(slug);
    return { slug, index, place: steder[index], score: steder[index].besog[0]?.bmo ?? 0 };
  });

const clearPlan = () => {
  route.plan = null;
  route.coordinates = [];
  route.links = [];
};

const ownStart = async () => {
  try {
    const position = await locate();
    if (inArea(position)) return position;
    route.message = 'Du er uden for København, så ruten starter ved første bolle.';
  } catch {
    route.message = 'Din placering kunne ikke findes, så ruten starter ved første bolle.';
  }
  return null;
};

const collectPoints = (origin, stops) => {
  const points = origin ? [origin] : [];
  const stationPoints = new Map();
  for (const stop of stops) {
    stop.point = points.length;
    points.push({ lat: stop.place.lat, lon: stop.place.lon });
  }
  if (route.settings.end !== 'station') return { points, stationPoints };
  for (const { place } of stops) {
    if (!place.st || stationPoints.has(place.st[0])) continue;
    const { lat, lon } = stationer[place.st[0]];
    stationPoints.set(place.st[0], points.length);
    points.push({ lat, lon });
  }
  return { points, stationPoints };
};

const planFor = (stops, metres, origin, stationPoints) => {
  const start = origin ? 0 : null;
  const ends = {
    sidste: null,
    start: order => start ?? order[0].point,
    station: order => {
      const { st } = order.at(-1).place;
      return st ? stationPoints.get(st[0]) : null;
    },
  };
  const options = {
    metres,
    start,
    end: ends[route.settings.end],
    startTime: startTime(route.settings.when),
    stay: route.settings.stay,
    statusAt: openingStatus,
  };
  return route.settings.manual || stops.length < 2
    ? schedule({ order: stops, ...options })
    : bestOrder({ stops, ...options });
};

const joinLines = (lines, path) => {
  const coordinates = [];
  const marks = [0];
  for (let i = 1; i < path.length; i++) {
    const line = lines[path[i - 1]][path[i]];
    if (line) coordinates.push(...(coordinates.length ? line.slice(1) : line));
    marks.push(Math.max(0, coordinates.length - 1));
  }
  return { coordinates, marks };
};

const keepBestOrder = plan => {
  route.stops = plan.order.map(stop => stop.slug);
  saveRoute();
  if (state.view === 'rute') setAddress(routeHash());
};

export const computeRoute = async () => {
  const run = ++latestRun;
  const stops = stopEntries();
  route.message = '';
  if (!stops.length) return clearPlan();
  const origin = route.settings.start === 'mig' ? await ownStart() : null;
  const { points, stationPoints } = collectPoints(origin, stops);
  let result;
  try {
    result = await askWorker(points);
  } catch {
    if (run !== latestRun) return;
    route.plan = null;
    route.message = 'Ruten kunne ikke beregnes lige nu. Prøv igen om lidt.';
    return;
  }
  if (run !== latestRun) return;
  const plan = planFor(stops, result.metres, origin, stationPoints);
  const path = plan.order.map(stop => stop.point);
  if (plan.end != null) path.push(plan.end);
  route.plan = plan;
  route.origin = origin;
  route.links = handoffLinks({
    points: path.map(index => points[index]),
    fromHere: Boolean(origin),
    apple: isAppleDevice,
    appleStops: appleSupportsStops(navigator.userAgent),
    phone: !finePointer.matches,
  });
  if (origin) path.unshift(0);
  Object.assign(route, joinLines(result.lines, path));
  if (!route.settings.manual && stops.length > 1) keepBestOrder(plan);
  rememberPlanKey();
};
