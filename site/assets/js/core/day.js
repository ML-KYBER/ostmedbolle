const DAY_MS = 86400000;
export const WEEKDAYS = ['mandag', 'tirsdag', 'onsdag', 'torsdag', 'fredag', 'lørdag', 'søndag'];
export const MONTHS = [
  'januar',
  'februar',
  'marts',
  'april',
  'maj',
  'juni',
  'juli',
  'august',
  'september',
  'oktober',
  'november',
  'december',
];

const PARTS = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Europe/Copenhagen',
  year: 'numeric',
  month: 'numeric',
  day: 'numeric',
});

/** Year, month and day in Copenhagen, wherever the visitor is. */
export const copenhagenDate = (now = new Date()) => {
  const parts = Object.fromEntries(
    PARTS.formatToParts(now).map(part => [part.type, Number(part.value)]),
  );
  return [parts.year, parts.month, parts.day];
};

/** The same day as one number, counted from 1970. */
export const copenhagenDay = now => {
  const [year, month, day] = copenhagenDate(now);
  return Date.UTC(year, month - 1, day) / DAY_MS;
};
