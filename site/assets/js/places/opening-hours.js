import { WEEKDAYS } from '../core/day.js';
import { steder } from './place-data.js';

const COPENHAGEN_CLOCK = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Europe/Copenhagen',
  weekday: 'short',
  hour: 'numeric',
  minute: 'numeric',
  hourCycle: 'h23',
});
const CLOCK_DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export const copenhagenNow = () => {
  const parts = Object.fromEntries(
    COPENHAGEN_CLOCK.formatToParts(new Date()).map(part => [part.type, part.value]),
  );
  return { day: CLOCK_DAYS.indexOf(parts.weekday), minutes: +parts.hour * 60 + +parts.minute };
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
  for (let daysAhead = 0; daysAhead <= 7; daysAhead++) {
    const opens = place.t[(now.day + daysAhead) % 7]
      .map(interval => interval[0])
      .filter(start => daysAhead || start > now.minutes)
      .sort((a, b) => a - b)[0];
    if (opens != null) return { open: false, daysAhead, day: (now.day + daysAhead) % 7, opens };
  }
  return { open: false };
};

const dayText = ({ daysAhead, day }) => {
  if (daysAhead === 0) return '';
  return daysAhead === 1 ? 'i morgen ' : `${WEEKDAYS[day]} `;
};

const opensText = status => `${dayText(status)}${formatTimeOfDay(status.opens)}`;

const shortStatusText = status => {
  if (!status) return 'åbningstider ukendt';
  return status.open ? `åbent til ${formatTimeOfDay(status.closes)}` : 'lukket nu';
};

export const openingStatusText = (status, short) => {
  if (short) return shortStatusText(status);
  if (!status) return 'Åbningstider ukendt';
  if (status.open) return `Åbent nu, til ${formatTimeOfDay(status.closes)}`;
  if (status.opens == null) return 'Lukket';
  return `Lukket, åbner ${opensText(status)}`;
};

export const openingSummary = (now = copenhagenNow()) => {
  let open = 0;
  let first = null;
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
