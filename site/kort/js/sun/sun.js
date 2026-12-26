const RADIANS = Math.PI / 180;
const MINUTE = 60000;
const DAY_MINUTES = 1440;
const YEAR_2000 = Date.UTC(2000, 0, 1, 12);
const HORIZON = -0.833;

const COPENHAGEN = { timeZone: 'Europe/Copenhagen' };
const HOUR = new Intl.DateTimeFormat('en-GB', {
  ...COPENHAGEN,
  hour: 'numeric',
  hourCycle: 'h23',
});
const ISO_DAY = new Intl.DateTimeFormat('sv-SE', COPENHAGEN);

export const CITY = { lat: 55.68, lon: 12.57 };

export const dayOf = time => ISO_DAY.format(time);

export const addDays = (day, count) =>
  new Date(Date.parse(`${day}T12:00:00Z`) + count * DAY_MINUTES * MINUTE)
    .toISOString()
    .slice(0, 10);

const midnightOf = day => {
  const noon = Date.parse(`${day}T12:00:00Z`);
  return noon - HOUR.format(noon) * 60 * MINUTE;
};

export const timeAt = (day, minutes) => midnightOf(day) + minutes * MINUTE;

export const minutesInto = (day, time) => (time - midnightOf(day)) / MINUTE;

const refraction = altitude =>
  altitude < -1 ? 0 : 0.017 / Math.tan((altitude + 10.3 / (altitude + 5.11)) * RADIANS);

export const sunAt = (time, { lat, lon } = CITY) => {
  const days = (time - YEAR_2000) / (DAY_MINUTES * MINUTE);
  const anomaly = (357.529 + 0.98560028 * days) * RADIANS;
  const longitude =
    (280.459 + 0.98564736 * days + 1.915 * Math.sin(anomaly) + 0.02 * Math.sin(2 * anomaly)) *
    RADIANS;
  const tilt = (23.439 - 0.00000036 * days) * RADIANS;
  const declination = Math.asin(Math.sin(tilt) * Math.sin(longitude));
  const ascension = Math.atan2(Math.cos(tilt) * Math.sin(longitude), Math.cos(longitude));
  const hourAngle = (280.46062 + 360.98564737 * days + lon) * RADIANS - ascension;
  const latitude = lat * RADIANS;
  const altitude =
    Math.asin(
      Math.sin(latitude) * Math.sin(declination) +
        Math.cos(latitude) * Math.cos(declination) * Math.cos(hourAngle),
    ) / RADIANS;
  const azimuth =
    Math.atan2(
      Math.sin(hourAngle),
      Math.cos(hourAngle) * Math.sin(latitude) - Math.tan(declination) * Math.cos(latitude),
    ) /
      RADIANS +
    180;
  return { altitude, apparent: altitude + refraction(altitude), azimuth };
};

const crossing = (day, dark, light) => {
  for (let i = 0; i < 14; i++) {
    const middle = (dark + light) / 2;
    if (sunAt(timeAt(day, middle)).altitude < HORIZON) dark = middle;
    else light = middle;
  }
  return Math.round(light);
};

export const daylightOn = day => {
  const noon = minutesInto(day, Date.parse(`${day}T12:00:00Z`)) - CITY.lon * 4;
  return { rise: crossing(day, noon - 690, noon), set: crossing(day, noon + 690, noon) };
};
