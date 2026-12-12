export const DOOR_COUNT = 24;
export const CALENDAR_YEAR = 2026;
export const SCRAMBLED = [
  7, 19, 3, 22, 11, 16, 24, 5, 14, 1, 20, 9, 18, 12, 4, 23, 8, 15, 2, 21, 10, 17, 6, 13,
];

const latestScore = place => place.besog[0]?.bmo ?? null;
const latestPrice = place => place.besog[0]?.pris ?? Infinity;

export const bestPlaces = places =>
  places
    .filter(place => latestScore(place) != null)
    .sort((a, b) => latestScore(b) - latestScore(a) || latestPrice(a) - latestPrice(b))
    .slice(0, DOOR_COUNT)
    .reverse()
    .map((place, index) => ({ door: index + 1, place }));

export const copenhagenToday = (now = new Date()) => {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Europe/Copenhagen',
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
    })
      .formatToParts(now)
      .map(part => [part.type, Number(part.value)]),
  );
  return { year: parts.year, month: parts.month, day: parts.day };
};

export const openDoors = ({ year, month, day }) => {
  if (year < CALENDAR_YEAR || (year === CALENDAR_YEAR && month < 12)) return 0;
  if (year === CALENDAR_YEAR && month === 12) return Math.min(day, DOOR_COUNT);
  return DOOR_COUNT;
};

export const waitText = door => `Vent til den ${door}. december`;

export const scoreText = score => score.toFixed(1).replace('.', ',');

export const visitDate = iso =>
  new Intl.DateTimeFormat('da-DK', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(`${iso}T00:00:00Z`));
