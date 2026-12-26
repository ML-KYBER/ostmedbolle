export const VERSION = 1;
const ZONE = 'Europe/Copenhagen';
const HOSTS_KEPT = 50;
const FIELDS = ['side', 'besoeg', 'indgang', 'kilde', 'enhed', 'andet', 'brug'];
const WEEKDAYS = { Mon: 0, Tue: 1, Wed: 2, Thu: 3, Fri: 4, Sat: 5, Sun: 6 };
const DAY = /^\d{4}-\d{2}-\d{2}$/;

const parts = new Intl.DateTimeFormat('en-GB', {
  timeZone: ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  hourCycle: 'h23',
  weekday: 'short',
});
const seen = new Map();

export function localOf(unix) {
  const hour = Math.floor(unix / 3600) * 3600;
  const known = seen.get(hour);
  if (known) return known;
  const map = Object.fromEntries(
    parts.formatToParts(new Date(hour * 1000)).map(part => [part.type, part.value]),
  );
  const value = {
    dag: `${map.year}-${map.month}-${map.day}`,
    time: Number(map.hour) % 24,
    ugedag: WEEKDAYS[map.weekday] ?? 0,
  };
  seen.set(hour, value);
  return value;
}

export function shiftDay(dag, days) {
  const [year, month, day] = dag.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day + days));
  return date.toISOString().slice(0, 10);
}

export function weekdayOf(dag) {
  const [year, month, day] = dag.split('-').map(Number);
  return (new Date(Date.UTC(year, month - 1, day)).getUTCDay() + 6) % 7;
}

export function isCounts(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

export const blank = () => Object.create(null);
export const own = (object, key) => Object.hasOwn(object, key);
export const whole = n => (Number.isInteger(n) && n > 0 ? n : 0);

export function addCounts(into, from) {
  if (!isCounts(from)) return into;
  for (const field of FIELDS) {
    const values = own(from, field) ? from[field] : null;
    if (!isCounts(values)) continue;
    const target = own(into, field) ? into[field] : (into[field] = blank());
    for (const [key, n] of Object.entries(values)) {
      if (whole(n) > 0) target[key] = (own(target, key) ? target[key] : 0) + n;
    }
  }
  return into;
}

export function total(counts, field) {
  return Object.values(counts?.[field] ?? {}).reduce((sum, n) => sum + n, 0);
}

export function emptyDay(dag) {
  return {
    v: VERSION,
    dag,
    taeller: blank(),
    timer: { besoeg: Array(24).fill(0), side: Array(24).fill(0) },
  };
}

export function copyDay(source) {
  return {
    v: VERSION,
    dag: source.dag,
    taeller: addCounts(blank(), source.taeller),
    timer: { besoeg: source.timer.besoeg.map(whole), side: source.timer.side.map(whole) },
  };
}

export function addHour(day, hour, counts) {
  addCounts(day.taeller, counts);
  day.timer.besoeg[hour] += total(counts, 'besoeg');
  day.timer.side[hour] += total(counts, 'side');
}

export function trimHosts(day) {
  const hosts = Object.entries(day.taeller.andet ?? {});
  if (hosts.length <= HOSTS_KEPT) return day;
  hosts.sort((a, b) => (a[0] === 'flere') - (b[0] === 'flere') || b[1] - a[1]);
  const kept = blank();
  for (const [host, n] of hosts.slice(0, HOSTS_KEPT)) kept[host] = n;
  const rest = hosts.slice(HOSTS_KEPT).reduce((sum, [, n]) => sum + n, 0);
  kept.flere = (own(kept, 'flere') ? kept.flere : 0) + rest;
  day.taeller.andet = kept;
  return day;
}

export function daysBetween(model, from, to) {
  const list = [];
  for (let dag = from; dag <= to; dag = shiftDay(dag, 1)) {
    list.push({ dag, value: model.days.get(dag) ?? null });
  }
  return list;
}

export function sumDays(list) {
  const counts = blank();
  for (const { value } of list) addCounts(counts, value?.taeller);
  return counts;
}

export function isDay(text) {
  return DAY.test(String(text));
}
