import { addDays, dayOf, daylightOn, minutesInto, sunAt, timeAt } from './sun.js';

const SKYLINE = { first: 40, step: 2, unitsPerDegree: 4 };
const LOWEST_SUN = 2.5;
const SAMPLE = 2;
const SHORTEST_RUN = 10;
const SMALL_GAP = 6;
const ROUNDING = 5;
const MOST_COURSES = 12;

const skylines = new Map();
const courses = new Map();
let rebuilt = [];
let loading = null;
let shown = { day: '', runs: [] };

export const loadSkylines = () =>
  (loading ??= import('../../horisonter.js').then(
    ({ horisonter, nybyg }) => {
      for (const [slug, [lon, lat, levels]] of Object.entries(horisonter))
        skylines.set(slug, {
          door: { lon, lat },
          levels: Uint8Array.from(atob(levels), character => character.charCodeAt(0)),
        });
      rebuilt = nybyg;
    },
    error => {
      loading = null;
      throw error;
    },
  ));

export const doorOf = slug => skylines.get(slug)?.door ?? null;

export const rebuiltQuarters = () => rebuilt;

const isLit = ({ levels }, { apparent, azimuth }) => {
  if (apparent < LOWEST_SUN) return false;
  const position = Math.min(
    levels.length - 1,
    Math.max(0, (azimuth - SKYLINE.first) / SKYLINE.step),
  );
  const before = Math.floor(position);
  const after = Math.min(before + 1, levels.length - 1);
  const level = levels[before] + (levels[after] - levels[before]) * (position - before);
  return apparent > level / SKYLINE.unitsPerDegree;
};

const courseOf = day => {
  if (!courses.has(day)) {
    const { rise, set } = daylightOn(day);
    const course = [];
    for (let minutes = rise; minutes <= set; minutes += SAMPLE)
      course.push({ minutes, sun: sunAt(timeAt(day, minutes)) });
    if (courses.size >= MOST_COURSES) courses.delete(courses.keys().next().value);
    courses.set(day, course);
  }
  return courses.get(day);
};

const toNearest = minutes => Math.round(minutes / ROUNDING) * ROUNDING;

export const sunRuns = (slug, day) => {
  const skyline = skylines.get(slug);
  const runs = [];
  if (!skyline) return runs;
  for (const { minutes, sun } of courseOf(day)) {
    if (!isLit(skyline, sun)) continue;
    const last = runs.at(-1);
    if (last && minutes - last[1] <= SMALL_GAP) last[1] = minutes;
    else runs.push([minutes, minutes]);
  }
  return runs
    .filter(([from, to]) => to - from >= SHORTEST_RUN)
    .map(([from, to]) => [toNearest(from), toNearest(to)]);
};

const runsOn = day => {
  if (shown.day !== day || shown.runs.length !== skylines.size)
    shown = { day, runs: [...skylines.keys()].map(slug => [slug, sunRuns(slug, day)]) };
  return shown.runs;
};

export const sunnySlugs = time => {
  const day = dayOf(time);
  const now = minutesInto(day, time);
  const isSunny = ([, runs]) => runs.some(([from, to]) => now >= from && now < to);
  return new Set(
    runsOn(day)
      .filter(isSunny)
      .map(([slug]) => slug),
  );
};

export const nextSunnyDay = (slug, day) => {
  for (let week = 1; week <= 53; week++) {
    if (!sunRuns(slug, addDays(day, week * 7)).length) continue;
    for (let ahead = week * 7 - 6; ahead < week * 7; ahead++)
      if (sunRuns(slug, addDays(day, ahead)).length) return addDays(day, ahead);
    return addDays(day, week * 7);
  }
  return null;
};
