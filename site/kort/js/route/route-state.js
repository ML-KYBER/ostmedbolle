import { storage } from '../../../assets/js/core/storage.js';
import { PLACE_SLUGS } from '../places/places.js';
import { state } from '../core/state.js';
import { STAY_CHOICES } from './route-plan.js';

const STORED_KEY = 'bmo-rute';
const AREA = { south: 55.6, west: 12.45, north: 55.74, east: 12.68 };

const stored = storage.read(STORED_KEY) ?? {};

export const route = {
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
  origin: null,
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

export const inArea = point =>
  point.lat > AREA.south &&
  point.lat < AREA.north &&
  point.lon > AREA.west &&
  point.lon < AREA.east;

export const canJoin = place => !place.lukket && inArea(place);

export const isOnRoute = index => index >= 0 && route.stops.includes(PLACE_SLUGS[index]);

export const saveRoute = () => {
  const { start, end, stay, manual } = route.settings;
  storage.write(STORED_KEY, { stops: route.stops, start, end, stay, manual });
};

export const routeHash = () => (route.stops.length ? `#rute/${route.stops.join('+')}` : '#rute');

const planKey = () =>
  JSON.stringify([
    route.stops,
    route.settings,
    route.settings.start === 'mig' ? (route.position ?? state.userPosition) : null,
  ]);

export const rememberPlanKey = () => {
  route.planKey = planKey();
};

export const planIsCurrent = () => route.planKey === planKey();
