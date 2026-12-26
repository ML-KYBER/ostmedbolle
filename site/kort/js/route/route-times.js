import { copenhagenNow } from '../../../assets/js/places/opening-hours.js';

const DAY = 1440;
const EARLY = 8 * 60;
const LATE = 20 * 60;
const TODAY_AT_NINE = { days: 0, minutes: 9 * 60 };
const TOMORROW_AT_TEN = { days: 1, minutes: 10 * 60 };

export const startTime = when => {
  const now = copenhagenNow();
  return when ? ((now.day + when.days) % 7) * DAY + when.minutes : now.day * DAY + now.minutes;
};

export const morningWhen = () => ({
  ...(copenhagenNow().minutes < EARLY ? TODAY_AT_NINE : TOMORROW_AT_TEN),
});

export const defaultWhen = () => {
  const nextHour = Math.ceil((copenhagenNow().minutes + 1) / 60) * 60;
  return nextHour > LATE ? { ...TOMORROW_AT_TEN } : { days: 0, minutes: nextHour };
};
