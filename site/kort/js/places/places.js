import { steder } from './place-data.js';
import { actions, state } from '../core/state.js';
import { createElement } from '../core/helpers.js';

export const COPENHAGEN_BOUNDS = [
  [12.515, 55.655],
  [12.61, 55.715],
];
export const DISTRICTS = [
  'Nørrebro',
  'Østerbro',
  'Indre by',
  'Frederiksberg',
  'Amager',
  'Vesterbro',
  'Nordvest',
];

export const COPENHAGEN_CENTRE = { lat: 55.676, lon: 12.568 };
const COPENHAGEN_CLOCK = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Europe/Copenhagen',
  weekday: 'short',
  hour: 'numeric',
  minute: 'numeric',
  hourCycle: 'h23',
});
const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const DAY_NAMES = ['mandag', 'tirsdag', 'onsdag', 'torsdag', 'fredag', 'lørdag', 'søndag'];

export const PLACE_SLUGS = steder.map(place => place.slug);

export const PLACES_BY_SCORE = steder
  .map((_, i) => i)
  .sort(
    (a, b) =>
      (steder[a].lukket ?? 0) - (steder[b].lukket ?? 0) ||
      (steder[b].besog[0].bmo ?? -1) - (steder[a].besog[0].bmo ?? -1) ||
      steder[a].navn.localeCompare(steder[b].navn, 'da'),
  );

export const activePlace = () => steder[state.activePlace] ?? state.unvisited;

export const showPlace = (place, flight, fromKeyboard) => {
  const index = steder.indexOf(place);
  if (index >= 0) actions.openPlace(index, flight, fromKeyboard);
  else actions.openUnvisited(place, flight, fromKeyboard);
};

export const locationOf = place =>
  place.adresse ? `${place.adresse.replace(/ (?=\S+$)/, '\u00a0')}, ${place.by}` : place.by;

export const boundsOf = places =>
  places.reduce(
    (bounds, place) => [
      [Math.min(bounds[0][0], place.lon), Math.min(bounds[0][1], place.lat)],
      [Math.max(bounds[1][0], place.lon), Math.max(bounds[1][1], place.lat)],
    ],
    [
      [180, 90],
      [-180, -90],
    ],
  );

export const distanceInMeters = (from, to) => {
  const radians = Math.PI / 180,
    haversine =
      Math.sin(((to.lat - from.lat) * radians) / 2) ** 2 +
      Math.cos(from.lat * radians) *
        Math.cos(to.lat * radians) *
        Math.sin(((to.lon - from.lon) * radians) / 2) ** 2;
  return 12742000 * Math.asin(Math.sqrt(haversine));
};

export const areaOf = place =>
  DISTRICTS.includes(place.by)
    ? place.by
    : distanceInMeters(place, COPENHAGEN_CENTRE) < 15000
      ? 'Resten af KBH'
      : place.by === 'Aarhus'
        ? 'Aarhus'
        : place.lat > 54.5 && place.lat < 57.8 && place.lon > 8 && place.lon < 15.2
          ? 'Resten af Danmark'
          : 'Udlandet';

export const copenhagenNow = () => {
  const parts = Object.fromEntries(
    COPENHAGEN_CLOCK.formatToParts(new Date()).map(part => [part.type, part.value]),
  );
  return { day: WEEKDAYS.indexOf(parts.weekday), minutes: +parts.hour * 60 + +parts.minute };
};

const formatClock = minutes => {
  const hour = minutes && minutes % 1440 === 0 ? 24 : Math.floor(minutes / 60) % 24;
  return `${hour}.${String(minutes % 60).padStart(2, '0')}`;
};

const formatTimeOfDay = minutes =>
  minutes % 1440 === 0 && minutes
    ? 'midnat'
    : `kl. ${Math.floor(minutes / 60) % 24}${minutes % 60 ? `.${String(minutes % 60).padStart(2, '0')}` : ''}`;

export const openingStatus = (place, now = copenhagenNow()) => {
  if (place.lukket || !place.t) return null;
  for (const [day, shift] of [
    [now.day, 0],
    [(now.day + 6) % 7, 1440],
  ])
    for (const [opens, closes] of place.t[day])
      if (now.minutes + shift >= opens && now.minutes + shift < closes)
        return { open: true, closes };
  for (let daysAhead = 0; daysAhead < 7; daysAhead++) {
    const opens = place.t[(now.day + daysAhead) % 7]
      .map(interval => interval[0])
      .filter(start => daysAhead || start > now.minutes)
      .sort((a, b) => a - b)[0];
    if (opens != null) return { open: false, daysAhead, day: (now.day + daysAhead) % 7, opens };
  }
  return { open: false };
};

const opensText = status =>
  `${status.daysAhead === 0 ? '' : status.daysAhead === 1 ? 'i morgen ' : `${DAY_NAMES[status.day]} `}${formatTimeOfDay(status.opens)}`;

export const openingStatusText = (status, short) => {
  if (short)
    return !status
      ? 'åbningstider ukendt'
      : status.open
        ? `åbent til ${formatTimeOfDay(status.closes)}`
        : 'lukket nu';
  if (!status) return 'Åbningstider ukendt';
  if (status.open) return `Åbent nu, til ${formatTimeOfDay(status.closes)}`;
  if (status.opens == null) return 'Lukket';
  return `Lukket, åbner ${opensText(status)}`;
};

export const openingSummary = (now = copenhagenNow()) => {
  let open = 0,
    first = null;
  for (const place of steder) {
    const status = openingStatus(place, now);
    if (status?.open) open++;
    else if (
      status?.opens != null &&
      (!first || status.daysAhead * 1440 + status.opens < first.daysAhead * 1440 + first.opens)
    )
      first = status;
  }
  return { open, opens: first && opensText(first) };
};

export const openingHoursDetails = place => {
  const status = openingStatus(place);
  if (!status) return createElement('p', 'aab', 'Åbningstider ukendt');
  const details = createElement('details', 'aab');
  details.append(createElement('summary', status.open ? 'ja' : 'nej', openingStatusText(status)));
  const list = createElement('ul'),
    today = copenhagenNow().day;
  place.t.forEach((intervals, day) => {
    const item = createElement(
      'li',
      [day === today && 'idag', !intervals.length && 'fri'].filter(Boolean).join(' ') || null,
    );
    item.append(
      createElement('span', null, DAY_NAMES[day][0].toUpperCase() + DAY_NAMES[day].slice(1)),
      createElement(
        'span',
        null,
        intervals.length
          ? intervals
              .map(([opens, closes]) => `${formatClock(opens)}\u2013${formatClock(closes)}`)
              .join(', ')
          : 'Lukket',
      ),
    );
    list.append(item);
  });
  const panel = createElement('div', 'tider');
  panel.append(
    list,
    createElement('small', null, 'Fra OpenStreetMap. Helligdage kan\u00a0afvige.'),
  );
  details.append(panel);
  const dismiss = e => {
    if (e.type === 'keydown') {
      if (e.key !== 'Escape') return;
      e.stopPropagation();
    } else if (details.contains(e.target)) return;
    details.open = false;
  };
  details.addEventListener('toggle', () => {
    if (details.open) {
      document.addEventListener('pointerdown', dismiss, true);
      document.addEventListener('keydown', dismiss, true);
    } else {
      document.removeEventListener('pointerdown', dismiss, true);
      document.removeEventListener('keydown', dismiss, true);
    }
  });
  return details;
};
