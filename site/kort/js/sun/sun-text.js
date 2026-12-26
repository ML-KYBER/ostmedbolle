import { joinWithAnd } from '../../../assets/js/core/text.js';
import { addDays, dayOf, minutesInto } from './sun.js';
import { nextSunnyDay, sunRuns } from './door-sun.js';
import { sunClock } from './sun-clock.js';

const DATE = new Intl.DateTimeFormat('da-DK', { day: 'numeric', month: 'long', timeZone: 'UTC' });

export const clockText = minutes =>
  `${Math.floor(minutes / 60)}.${String(Math.floor(minutes % 60)).padStart(2, '0')}`;

const shortClockText = minutes => clockText(minutes).replace('.00', '');

export const dateText = day => DATE.format(new Date(`${day}T12:00:00Z`));

const middleOf = ([from, to]) => (from + to) / 2;

const longest = (runs, count) =>
  [...runs].sort((a, b) => b[1] - b[0] - (a[1] - a[0])).slice(0, count);

const runsText = runs =>
  `kl. ${joinWithAnd(
    longest(runs, 2)
      .sort((a, b) => a[0] - b[0])
      .map(run => run.map(shortClockText).join(' til ')),
  )}`;

const describe = (hasSun, rest, best) => ({
  text: `${hasSun ? 'Sol' : 'Ingen sol'} foran døren ${rest}`,
  short: `${hasSun ? 'sol' : 'ingen sol'} ${rest}`,
  best,
});

const describeNextSun = (slug, day, today) => {
  const next = nextSunnyDay(slug, day);
  if (!next)
    return {
      text: 'Solen når aldrig døren her',
      short: 'solen når aldrig døren',
      best: null,
    };
  return describe(false, `før ${next === addDays(today, 1) ? 'i morgen' : dateText(next)}`, {
    day: next,
    minutes: middleOf(longest(sunRuns(slug, next), 1)[0]),
  });
};

export const describeDoorSun = slug => {
  const now = Date.now();
  const today = dayOf(now);
  let day = sunClock.on ? sunClock.day : today;
  let minutes = sunClock.on ? sunClock.minutes : minutesInto(today, now);
  let runs = sunRuns(slug, day);
  if (!sunClock.on && runs.length && runs.at(-1)[1] <= minutes) {
    day = addDays(today, 1);
    minutes = 0;
    runs = sunRuns(slug, day);
  }
  if (!runs.length) return describeNextSun(slug, day, today);
  const best = { day, minutes: middleOf(longest(runs, 1)[0]) };
  if (day !== today) {
    const word = day === addDays(today, 1) ? 'i morgen' : dateText(day);
    return describe(true, `${word} ${runsText(runs)}`, best);
  }
  const current = runs.find(([from, to]) => from <= minutes && minutes < to);
  const left = runs.filter(([from]) => from > minutes);
  if (current) return describe(true, `til kl. ${shortClockText(current[1])}`, { day, minutes });
  if (left.length)
    return describe(true, runsText(left), { day, minutes: middleOf(longest(left, 1)[0]) });
  return describe(false, `efter kl. ${shortClockText(runs.at(-1)[1])}`, best);
};
