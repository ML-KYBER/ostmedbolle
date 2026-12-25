import { steder, stationer } from '../places/place-data.js';
import { map, showUserMarker } from '../map/map.js';
import { trustedWorkerUrl } from '../map/setup.js';
import {
  createReturnButton,
  deselectPlace,
  openSheet,
  replaceSheetContent,
  resizeSheetAround,
  setAddress,
  sheet,
  sheetContent,
  updateToolbarButtons,
} from '../core/panel.js';
import { PLACE_SLUGS, copenhagenNow, distanceInMeters, openingStatus } from '../places/places.js';
import { resetVote } from '../community/vote-data.js';
import { actions, state } from '../core/state.js';
import {
  createButton,
  createElement,
  createIcon,
  finePointer,
  flashCopied,
  hasMap,
  isAppleDevice,
  narrowScreen,
  readStored,
  shareOrCopy,
  writeStored,
} from '../core/helpers.js';
import {
  MAX_STOPS,
  STAY_CHOICES,
  appleSupportsStops,
  bestOrder,
  handoffLinks,
  schedule,
  suggest,
} from './route-plan.js';
import { renderRouteCard, renderRouteCompact, summaryText } from './route-card.js';
import { fitRoute, hideRouteOnMap, showRouteOnMap } from './route-map.js';
import { startFlight } from './route-fly.js';

const STORED_KEY = 'bmo-rute';
const AREA = { south: 55.6, west: 12.45, north: 55.74, east: 12.68 };
const POOL_SIZE = 12;
const RADIUS = { 2: 2500, 4: 4000 };
const ROUTE_ICON = ['M5 18.5c4 0 3.5-6 7-6s3-6 7-6', 'M5 18.5h.01', 'M19 6.5h.01'];
const PLUS_ICON = ['M16.5 15v6', 'M13.5 18h6'];

const stored = readStored(STORED_KEY) ?? {};
const route = {
  stops: (Array.isArray(stored.stops) ? stored.stops : []).filter(slug =>
    PLACE_SLUGS.includes(slug),
  ),
  settings: {
    start: stored.start === 'mig' ? 'mig' : 'forste',
    end: ['sidste', 'station', 'start'].includes(stored.end) ? stored.end : 'sidste',
    stay: STAY_CHOICES.includes(stored.stay) ? stored.stay : 15,
    manual: stored.manual === true,
    when: null,
  },
  form: { from: 'mig', size: 2, openOnly: true, topOnly: true },
  plan: null,
  planKey: '',
  coordinates: [],
  marks: [],
  links: [],
  message: '',
  searching: false,
  suggestion: null,
  skip: [],
  position: null,
  cameFrom: null,
  full: false,
};

let worker = null,
  nextRequest = 1,
  run = 0,
  pill = null;
const waiting = new Map();

const inArea = point =>
  point.lat > AREA.south &&
  point.lat < AREA.north &&
  point.lon > AREA.west &&
  point.lon < AREA.east;

const canJoin = place => !place.lukket && inArea(place);

export const isOnRoute = index => index >= 0 && route.stops.includes(PLACE_SLUGS[index]);

const save = () => {
  const { start, end, stay, manual } = route.settings;
  writeStored(STORED_KEY, { stops: route.stops, start, end, stay, manual });
};

const routeHash = () => (route.stops.length ? `#rute/${route.stops.join('+')}` : '#rute');

const askWorker = points =>
  new Promise((resolve, reject) => {
    if (!worker) {
      worker = new Worker(trustedWorkerUrl(new URL('./route-worker.js', import.meta.url).href), {
        type: 'module',
      });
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
    }
    const id = nextRequest++;
    waiting.set(id, { resolve, reject });
    worker.postMessage({ id, type: 'route', points });
  });

const locate = () =>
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

const startTime = (when = route.settings.when) => {
  const now = copenhagenNow();
  return when ? ((now.day + when.days) % 7) * 1440 + when.minutes : now.day * 1440 + now.minutes;
};

const morningWhen = () =>
  copenhagenNow().minutes < 8 * 60 ? { days: 0, minutes: 9 * 60 } : { days: 1, minutes: 10 * 60 };

const defaultWhen = () => {
  const now = copenhagenNow();
  const next = Math.ceil((now.minutes + 1) / 60) * 60;
  return next > 20 * 60 ? { days: 1, minutes: 10 * 60 } : { days: 0, minutes: next };
};

const statusAt = (place, clock) => openingStatus(place, clock);

const stopEntries = () =>
  route.stops.map(slug => {
    const index = PLACE_SLUGS.indexOf(slug);
    return { slug, index, place: steder[index], score: steder[index].besog[0]?.bmo ?? 0 };
  });

const planKey = () =>
  JSON.stringify([
    route.stops,
    route.settings,
    route.settings.start === 'mig' ? (route.position ?? state.userPosition) : null,
  ]);

const joinLines = (lines, path, marks) => {
  const coordinates = [];
  marks.push(0);
  for (let i = 1; i < path.length; i++) {
    const line = lines[path[i - 1]][path[i]];
    if (line) coordinates.push(...(coordinates.length ? line.slice(1) : line));
    marks.push(Math.max(0, coordinates.length - 1));
  }
  return coordinates;
};

const compute = async () => {
  const mine = ++run;
  const stops = stopEntries();
  route.message = '';
  if (!stops.length) {
    route.plan = null;
    route.coordinates = [];
    route.links = [];
    return;
  }
  let origin = null;
  if (route.settings.start === 'mig') {
    try {
      origin = await locate();
      if (!inArea(origin)) {
        route.message = 'Du er uden for København, så ruten starter ved første bolle.';
        origin = null;
      }
    } catch {
      route.message = 'Din placering kunne ikke findes, så ruten starter ved første bolle.';
    }
  }
  const points = [];
  if (origin) points.push(origin);
  const offset = points.length;
  stops.forEach((stop, i) => {
    stop.point = offset + i;
    points.push({ lat: stop.place.lat, lon: stop.place.lon });
  });
  const stationPoint = new Map();
  if (route.settings.end === 'station')
    for (const stop of stops)
      if (stop.place.st && !stationPoint.has(stop.place.st[0])) {
        const station = stationer[stop.place.st[0]];
        stationPoint.set(stop.place.st[0], points.length);
        points.push({ lat: station.lat, lon: station.lon });
      }
  let result;
  try {
    result = await askWorker(points);
  } catch {
    if (mine !== run) return;
    route.plan = null;
    route.message = 'Ruten kunne ikke beregnes lige nu. Prøv igen om lidt.';
    return;
  }
  if (mine !== run) return;
  const start = origin ? 0 : null;
  const endOf = {
    sidste: null,
    start: order => start ?? order[0].point,
    station: order => {
      const last = order[order.length - 1].place;
      return last.st ? stationPoint.get(last.st[0]) : null;
    },
  }[route.settings.end];
  const options = {
    metres: result.metres,
    start,
    end: endOf,
    startTime: startTime(),
    stay: route.settings.stay,
    statusAt,
  };
  const plan =
    route.settings.manual || stops.length < 2
      ? schedule({ order: stops, ...options })
      : bestOrder({ stops, ...options });
  const path = [...(origin ? [0] : []), ...plan.order.map(stop => stop.point)];
  if (plan.end != null) path.push(plan.end);
  route.plan = plan;
  route.origin = origin;
  route.marks = [];
  route.coordinates = joinLines(result.lines, path, route.marks);
  const handoff = path
    .slice(origin ? 1 : 0)
    .map(index => (index === 0 && origin ? origin : points[index]));
  route.links = handoffLinks({
    points: handoff,
    fromHere: Boolean(origin),
    apple: isAppleDevice,
    appleStops: appleSupportsStops(navigator.userAgent),
    phone: !finePointer.matches,
  });
  if (!route.settings.manual && stops.length > 1) {
    route.stops = plan.order.map(stop => stop.slug);
    save();
    if (state.view === 'rute') setAddress(routeHash());
  }
  route.planKey = planKey();
};

const endLabel = () => {
  const plan = route.plan;
  if (!plan?.endLeg) return '';
  if (route.settings.end === 'start')
    return route.origin ? 'Tilbage ved start' : 'Tilbage ved første bolle';
  const last = plan.order[plan.order.length - 1].place;
  return last.st ? `Slut ved ${stationer[last.st[0]].navn}` : '';
};

const handlers = {
  openPlace: (index, fromKeyboard) => actions.openPlace(index, 'fly', fromKeyboard),
  move: (index, direction) => {
    const slug = PLACE_SLUGS[index];
    const from = route.stops.indexOf(slug),
      to = from + direction;
    if (from < 0 || to < 0 || to >= route.stops.length) return;
    route.stops.splice(from, 1);
    route.stops.splice(to, 0, slug);
    route.settings.manual = true;
    changed();
  },
  remove: index => {
    route.stops = route.stops.filter(slug => slug !== PLACE_SLUGS[index]);
    changed();
  },
  bestOrder: () => {
    route.settings.manual = false;
    changed();
  },
  set: values => {
    Object.assign(route.settings, values);
    changed();
  },
  form: values => {
    Object.assign(route.form, values);
    route.skip = [];
    render();
  },
  full: e => {
    resizeSheetAround(() => {
      route.full = true;
      sheet.classList.remove('kort-ind');
      sheetContent.scrollTop = 0;
    });
    if (e?.detail === 0) visibleHeading()?.focus({ preventScroll: true });
  },
  fly: e => {
    const offset = route.origin ? 1 : 0;
    startFlight(
      {
        coordinates: route.coordinates,
        stops: route.plan.order.map((stop, i) => ({
          place: stop.place,
          visit: route.plan.visits[i],
          at: route.marks[offset + i],
        })),
      },
      e?.detail === 0,
    );
  },
  suggest: () => suggestRoute(),
  suggestAgain: () => suggestRoute(true),
  share: async button => {
    const url = `${location.origin}/kort/${routeHash()}`;
    const text = route.plan ? `${summaryText(route.plan)}. Tag med på Bolleruten.` : 'Bolleruten';
    if (await shareOrCopy({ title: 'Bolleruten', text, url }, url)) flashCopied(button);
  },
  clear: () => {
    route.stops = [];
    route.suggestion = null;
    route.skip = [];
    route.settings.manual = false;
    changed();
  },
};

const model = () => ({
  stops: route.stops,
  plan: route.stops.length ? route.plan : null,
  settings: route.settings,
  stayChoices: STAY_CHOICES,
  defaultWhen: defaultWhen(),
  startLabel: route.plan && route.origin ? 'Start ved din placering' : '',
  endLabel: endLabel(),
  links: route.links,
  canFly: Boolean(
    hasMap() &&
    route.plan?.reachable &&
    route.plan.visits.length > 1 &&
    route.coordinates.length > 1 &&
    route.planKey === planKey(),
  ),
  message: route.message,
  form: route.form,
  searching: route.searching,
  canRetry: Boolean(route.suggestion && route.suggestion.stops === route.stops.join('+')),
});

const render = () => {
  if (state.view !== 'rute') return;
  const focusKey = sheet.contains(document.activeElement)
    ? document.activeElement.getAttribute('aria-label') || document.activeElement.textContent
    : null;
  const scroll = sheetContent.scrollTop;
  const shown = model();
  const sections = [renderRouteCard(shown, handlers)];
  if (shown.stops.length) sections.unshift(renderRouteCompact(shown, handlers));
  if (route.cameFrom) sections.unshift(createReturnButton(route.cameFrom));
  const short = narrowScreen.matches && !route.full && shown.stops.length > 0;
  replaceSheetContent(() => sheetContent.replaceChildren(...sections), {
    mode: short ? 'kort' : '',
  });
  sheetContent.scrollTop = scroll;
  if (focusKey) {
    const again = [...sheetContent.querySelectorAll('button, a, input')].find(
      element =>
        !element.disabled &&
        (element.getAttribute('aria-label') || element.textContent) === focusKey,
    );
    (again ?? visibleHeading())?.focus({ preventScroll: true });
  }
};

const visibleHeading = () =>
  [...sheetContent.querySelectorAll('h2')].find(heading => heading.offsetParent);

const refreshMap = animate => {
  const onScreen =
    state.view === 'rute' ||
    state.view === 'flyv' ||
    (state.view === 'sted' && isOnRoute(state.activePlace));
  if (!onScreen || !route.plan || route.planKey !== planKey()) {
    hideRouteOnMap();
    return false;
  }
  showRouteOnMap(
    {
      coordinates: route.coordinates,
      stops: route.plan.order.map(stop => ({ index: stop.index, place: stop.place })),
      selected: state.view === 'sted' ? state.activePlace : -1,
    },
    animate,
  );
  return true;
};

const updatePill = () => {
  if (!pill) return;
  const count = route.stops.length;
  pill.hidden = !count || state.view === 'rute';
  pill.lastChild.textContent = `Din rute: ${count} ${count === 1 ? 'bolle' : 'boller'}`;
};

const refreshToggles = () => {
  for (const button of document.querySelectorAll('[data-rute]')) paintToggle(button);
};

const changed = async () => {
  save();
  updatePill();
  refreshToggles();
  if (state.view === 'rute') setAddress(routeHash());
  if (!route.plan) render();
  await compute();
  render();
  if (refreshMap(true) && state.view === 'rute') fitRoute(route.coordinates);
};

const tryMiddle = () => (hasMap() ? 'Prøv med kortets midte.' : 'Prøv midt i København.');

const suggestRoute = async again => {
  if (route.searching) return;
  route.searching = true;
  route.message = '';
  render();
  const finish = message => {
    route.searching = false;
    route.message = message;
    render();
  };
  let origin;
  if (route.form.from === 'mig') {
    try {
      origin = await locate();
    } catch {
      return finish(`Din placering kunne ikke findes. ${tryMiddle()}`);
    }
  } else {
    const centre = map.getCenter();
    origin = { lat: centre.lat, lon: centre.lng };
  }
  if (!inArea(origin))
    return finish(
      `Bolleruten virker kun i København. ${hasMap() ? 'Flyt kortet derhen og prøv igen.' : tryMiddle()}`,
    );
  const pool = steder
    .map((place, index) => ({
      slug: place.slug,
      index,
      place,
      score: place.besog[0]?.bmo ?? null,
      distance: distanceInMeters(origin, place),
    }))
    .filter(
      stop =>
        canJoin(stop.place) &&
        stop.score != null &&
        (!route.form.topOnly || stop.score >= 5) &&
        stop.distance <= RADIUS[route.form.size],
    )
    .sort((a, b) => b.score - a.score || a.distance - b.distance)
    .slice(0, POOL_SIZE);
  if (pool.length < route.form.size)
    return finish('Der er ikke boller nok i nærheden. Prøv uden filtre eller et andet sted.');
  let result;
  try {
    result = await askWorker([
      origin,
      ...pool.map(stop => ({ lat: stop.place.lat, lon: stop.place.lon })),
    ]);
  } catch {
    return finish('Ruten kunne ikke beregnes lige nu. Prøv igen om lidt.');
  }
  pool.forEach((stop, i) => (stop.point = i + 1));
  if (!again) route.skip = [];
  const attempt = when =>
    suggest({
      pool,
      size: route.form.size,
      metres: result.metres,
      start: 0,
      startTime: startTime(when),
      stay: route.settings.stay,
      statusAt,
      openOnly: route.form.openOnly,
      skip: route.skip,
    });
  let when = route.settings.when;
  let pick = attempt(when);
  let note = '';
  if (!pick && route.form.openOnly && !when) {
    when = morningWhen();
    pick = attempt(when);
    if (pick)
      note = `Det meste er lukket nu, så ruten er lagt ${when.days ? 'i morgen' : 'i dag'} kl. ${when.minutes / 60}.`;
  }
  if (!pick)
    return finish(
      route.skip.length
        ? 'Der er ikke flere ruter, der passer. Prøv uden filtre eller et andet sted.'
        : 'Ingen rute passer lige nu. Prøv uden filtre, eller start et andet sted.',
    );
  route.skip.push(pick.key);
  route.stops = pick.plan.order.map(stop => stop.slug);
  route.settings.start = route.form.from === 'mig' ? 'mig' : 'forste';
  route.settings.manual = false;
  route.settings.when = when;
  route.suggestion = { stops: route.stops.join('+') };
  route.searching = false;
  await changed();
  route.suggestion = { stops: route.stops.join('+') };
  if (note) route.message = route.message ? `${note} ${route.message}` : note;
  render();
};

const paintToggle = button => {
  const index = +button.dataset.rute;
  const on = isOnRoute(index);
  const full = !on && route.stops.length >= MAX_STOPS;
  const text = on ? 'Fjern fra ruten' : full ? 'Ruten er fuld' : 'Tilføj til ruten';
  button.disabled = full;
  button.classList.toggle('paa', on);
  if (button.classList.contains('rund')) button.setAttribute('aria-label', text);
  else button.lastChild.textContent = text;
};

export const routeToggle = (index, compact) => {
  const place = steder[index];
  if (!canJoin(place)) return null;
  const button = createButton(compact ? 'del rund rute-plus' : 'ig del rute-plus');
  button.dataset.rute = index;
  button.append(createIcon(...ROUTE_ICON, ...(compact ? PLUS_ICON : [])));
  if (!compact) button.append(createElement('span'));
  paintToggle(button);
  button.addEventListener('click', () => {
    const slug = PLACE_SLUGS[index];
    if (isOnRoute(index)) route.stops = route.stops.filter(s => s !== slug);
    else if (route.stops.length < MAX_STOPS) route.stops.push(slug);
    route.suggestion = null;
    if (pill && !pill.hidden && !finePointer.matches)
      pill.animate({ transform: ['scale(1.12)', 'none'] }, 320);
    changed();
  });
  return button;
};

export const openRoute = (fromKeyboard = false, slugs = null) => {
  if (slugs) {
    const valid = [...new Set(slugs)].filter(slug => {
      const index = PLACE_SLUGS.indexOf(slug);
      return index >= 0 && canJoin(steder[index]);
    });
    if (valid.length) {
      route.stops = valid.slice(0, MAX_STOPS);
      route.settings.manual = route.stops.length > 2;
      route.settings.start = 'forste';
      route.suggestion = null;
      save();
    }
  }
  if (state.view === 'liste' || state.view === 'mere') {
    if (state.view === 'liste') state.listScrollTop = sheetContent.scrollTop;
    route.cameFrom = state.view;
  } else if (state.view !== 'rute') route.cameFrom = null;
  if (state.view !== 'rute') route.full = false;
  state.view = 'rute';
  state.cameFromList = false;
  resetVote();
  deselectPlace();
  updateToolbarButtons();
  sheet.setAttribute('aria-label', 'Bolleruten');
  setAddress(routeHash());
  render();
  openSheet();
  if (fromKeyboard) visibleHeading()?.focus({ preventScroll: true });
  changed();
};

export const routeViewChanged = () => {
  updatePill();
  refreshMap(false);
};

export const setupRoute = () => {
  pill = createButton('rute-pille');
  pill.append(createIcon(...ROUTE_ICON), createElement('span'));
  pill.addEventListener('click', e => openRoute(e.detail === 0));
  document.querySelector('.top').after(pill);
  updatePill();
  if (route.stops.length) map.once('load', () => compute().then(() => refreshMap(false)));
};
