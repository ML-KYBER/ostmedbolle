const ZONE = 'Europe/Copenhagen';
const DAY = 86400;
const NBSP = ' ';
const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})/;

const monthDay = new Intl.DateTimeFormat('da-DK', { day: 'numeric', month: 'short' });
const monthDayYear = new Intl.DateTimeFormat('da-DK', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
});
const dayMonthYear = new Intl.DateTimeFormat('da-DK', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
});
const longDay = new Intl.DateTimeFormat('da-DK', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
});
const clockFormat = new Intl.DateTimeFormat('da-DK', {
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
  timeZone: ZONE,
});
const dayKey = new Intl.DateTimeFormat('en-CA', { timeZone: ZONE });

function parseDate(value) {
  if (value instanceof Date) return value;
  const parts = ISO_DATE.exec(String(value));
  if (parts) return new Date(Number(parts[1]), Number(parts[2]) - 1, Number(parts[3]));
  return new Date(value);
}

export function number(value, decimals) {
  if (value === null || value === undefined || Number.isNaN(Number(value))) return '';
  const options =
    decimals === undefined
      ? { maximumFractionDigits: 2 }
      : { minimumFractionDigits: decimals, maximumFractionDigits: decimals };
  return new Intl.NumberFormat('da-DK', options).format(Number(value));
}

export function price(value) {
  if (value === null || value === undefined || Number.isNaN(Number(value))) return '';
  const whole = Number.isInteger(Number(value));
  return `${number(value, whole ? 0 : 2)}${NBSP}kr.`;
}

export function date(iso) {
  const day = parseDate(iso);
  if (Number.isNaN(day.getTime())) return '';
  const format = day.getFullYear() === new Date().getFullYear() ? monthDay : monthDayYear;
  return format.format(day);
}

export function fullDate(iso) {
  const day = new Date(`${iso}T12:00:00`);
  return Number.isNaN(day.getTime()) ? '' : dayMonthYear.format(day);
}

export function longDate(value = new Date()) {
  const text = longDay.format(parseDate(value));
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export function clock(unix) {
  return clockFormat.format(new Date(unix * 1000));
}

export function namesByCount(counts) {
  return [...counts]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'da'))
    .map(([name]) => name);
}

export function since(unix) {
  const then = new Date(unix * 1000);
  const today = dayKey.format(new Date());
  if (dayKey.format(then) === today) return 'i dag';
  if (dayKey.format(new Date(Date.now() - DAY * 1000)) === dayKey.format(then)) return 'i går';
  return date(then);
}
