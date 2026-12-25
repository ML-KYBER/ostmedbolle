import { get, post } from '../core/api-client.js';
import { decode, encode } from '../core/base64url.js';
import { signers, statsKeys } from '../keys/e2e-keys.js';

const VERSION = 1;
const ZONE = 'Europe/Copenhagen';
const BATCH = 20;
const BODY_MAX = 40000;
const PAD = 256;
const HOSTS_KEPT = 50;
const FIELDS = ['side', 'besoeg', 'indgang', 'kilde', 'enhed', 'andet', 'brug'];
const WEEKDAYS = { Mon: 0, Tue: 1, Wed: 2, Thu: 3, Fri: 4, Sat: 5, Sun: 6 };
const DAY = /^\d{4}-\d{2}-\d{2}$/;

const subtle = () => globalThis.crypto.subtle;
const utf8 = text => new TextEncoder().encode(text);
const readText = bytes => new TextDecoder('utf-8', { fatal: true }).decode(bytes);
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

function isCounts(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

const blank = () => Object.create(null);
const own = (object, key) => Object.hasOwn(object, key);
const whole = n => (Number.isInteger(n) && n > 0 ? n : 0);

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

function copyDay(source) {
  return {
    v: VERSION,
    dag: source.dag,
    taeller: addCounts(blank(), source.taeller),
    timer: { besoeg: source.timer.besoeg.map(whole), side: source.timer.side.map(whole) },
  };
}

function addHour(day, hour, counts) {
  addCounts(day.taeller, counts);
  day.timer.besoeg[hour] += total(counts, 'besoeg');
  day.timer.side[hour] += total(counts, 'side');
}

function trimHosts(day) {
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

async function openHour(keys, row) {
  const box = decode(row.boks);
  if (box.length < 61 || box[0] !== VERSION) throw new Error('boks');
  const epk = box.slice(1, 33);
  const peer = await subtle().importKey('raw', epk, { name: 'X25519' }, false, []);
  const shared = new Uint8Array(
    await subtle().deriveBits({ name: 'X25519', public: peer }, keys.privateKey, 256),
  );
  const base = await subtle().importKey('raw', shared, 'HKDF', false, ['deriveKey']);
  shared.fill(0);
  const salt = new Uint8Array(64);
  salt.set(epk);
  salt.set(keys.publicKey, 32);
  const key = await subtle().deriveKey(
    { name: 'HKDF', hash: 'SHA-256', salt, info: utf8('bmo-stat/v1') },
    base,
    { name: 'AES-GCM', length: 256 },
    false,
    ['decrypt'],
  );
  const plain = await subtle().decrypt(
    { name: 'AES-GCM', iv: box.subarray(33, 45), additionalData: utf8(`bmo-stat/v1|${row.t}`) },
    key,
    box.subarray(45),
  );
  const value = JSON.parse(readText(new Uint8Array(plain)));
  if (value?.v !== VERSION || value.t !== row.t || !isCounts(value.taeller))
    throw new Error('boks');
  return addCounts(blank(), value.taeller);
}

async function openHours(keys, rows) {
  const opened = [];
  const spare = [];
  const tags = new Set();
  let failed = 0;
  for (const row of rows) {
    let taeller;
    try {
      taeller = await openHour(keys, row);
    } catch {
      failed += 1;
      continue;
    }
    const tag = row.boks.slice(0, 44);
    const hour = { id: row.id, t: row.t, ...localOf(row.t), taeller };
    if (tags.has(tag)) {
      spare.push(hour);
      continue;
    }
    tags.add(tag);
    opened.push(hour);
  }
  return { opened, spare, failed };
}

const dayAad = (dag, nr) => `bmo-studio/v1/statistik-dag|${dag}|${nr}`;

async function sealDay(keys, value) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const text = utf8(JSON.stringify(value));
  const padded = new Uint8Array(Math.ceil((text.length + 1) / PAD) * PAD).fill(32);
  padded.set(text);
  const sealed = new Uint8Array(
    await subtle().encrypt(
      { name: 'AES-GCM', iv, additionalData: utf8(dayAad(value.dag, keys.nr)) },
      keys.dayKey,
      padded,
    ),
  );
  const box = new Uint8Array(14 + sealed.length);
  box[0] = VERSION;
  box[1] = keys.nr;
  box.set(iv, 2);
  box.set(sealed, 14);
  return encode(box);
}

async function openDay(keys, row) {
  const box = decode(row.boks);
  if (box.length < 30 || box[0] !== VERSION || box[1] !== keys.nr) throw new Error('boks');
  const plain = await subtle().decrypt(
    { name: 'AES-GCM', iv: box.subarray(2, 14), additionalData: utf8(dayAad(row.dag, box[1])) },
    keys.dayKey,
    box.subarray(14),
  );
  const value = JSON.parse(readText(new Uint8Array(plain)));
  const hours = value?.timer;
  if (
    value?.v !== VERSION ||
    value.dag !== row.dag ||
    !isCounts(value.taeller) ||
    !Array.isArray(hours?.besoeg) ||
    hours.besoeg.length !== 24 ||
    !Array.isArray(hours?.side) ||
    hours.side.length !== 24
  )
    throw new Error('boks');
  return copyDay(value);
}

async function openDays(keys, rows) {
  const days = new Map();
  const unreadable = new Set();
  let failed = 0;
  for (const row of rows) {
    try {
      days.set(row.dag, { rev: row.rev, value: await openDay(keys, row) });
    } catch {
      unreadable.add(row.dag);
      failed += 1;
    }
  }
  return { days, unreadable, failed };
}

export async function registerKey(keys, behold = []) {
  const pk = encode(keys.publicKey);
  const sig = encode(await signers().ed(`bmo-stat/v1/noegle|${pk}`));
  return post('statistik-noegle', { pk, sig, behold });
}

const gemMessage = (dage, timer) =>
  `bmo-stat/v1/gem|${dage.map(day => `${day.dag}.${day.rev}.${day.boks}`).join(',')}|${timer.join(',')}`;

async function saveDays(keys, found, stored, unreadable, today) {
  const grouped = new Map();
  for (const [hour, counted] of [
    ...found.opened.map(hour => [hour, true]),
    ...found.spare.map(hour => [hour, false]),
  ]) {
    if (hour.dag >= today || unreadable.has(hour.dag)) continue;
    if (!grouped.has(hour.dag)) grouped.set(hour.dag, { hours: [], ids: [] });
    const group = grouped.get(hour.dag);
    if (counted) group.hours.push(hour);
    group.ids.push(hour.id);
  }
  let dage = [];
  let timer = [];
  let size = 0;
  const send = async () => {
    if (dage.length === 0) return;
    const sig = encode(await signers().ed(gemMessage(dage, timer)));
    await post('statistik-gem', { dage, timer, sig });
    dage = [];
    timer = [];
    size = 0;
  };
  for (const dag of [...grouped.keys()].sort()) {
    const { hours, ids } = grouped.get(dag);
    const before = stored.get(dag);
    const value = before ? copyDay(before.value) : emptyDay(dag);
    for (const hour of hours) addHour(value, hour.time, hour.taeller);
    const boks = await sealDay(keys, trimHosts(value));
    const cost = boks.length + 40 + ids.length * 12;
    if (dage.length >= BATCH || (dage.length > 0 && size + cost > BODY_MAX)) await send();
    dage.push({ dag, rev: before?.rev ?? 0, boks });
    timer.push(...ids);
    size += cost;
  }
  await send();
  return grouped.size;
}

export async function loadStats({ days = 100, scope = 'alle' } = {}) {
  let keys;
  let reply;
  try {
    keys = await statsKeys();
    reply = await get('statistik', { dage: days, timer: scope });
  } catch (error) {
    if (keys && !(error?.status === 403 && error.code === 'laast')) throw error;
    return { locked: true, error };
  }
  const base = {
    now: reply.tid,
    today: localOf(reply.tid).dag,
    minutes: reply.minutter ?? [],
    current: reply.nu,
    actions: reply.handlinger ?? {},
    publishes: reply.udgivelser ?? [],
  };
  const mine = encode(keys.publicKey);
  if (!reply.klar || !reply.noegle) {
    await registerKey(keys);
    reply = await get('statistik', { dage: days, timer: scope });
  }
  if (reply.noegle !== mine) return { ...base, mismatch: true, keys };
  let failed = 0;
  let opened = [];
  let stored = new Map();
  for (let round = 0; ; round += 1) {
    const found = await openHours(keys, reply.timer);
    ({ opened, failed } = found);
    const known = await openDays(keys, reply.dage);
    stored = known.days;
    failed += known.failed;
    const today = localOf(reply.tid).dag;
    const past = [...found.opened, ...found.spare].filter(hour => hour.dag < today);
    if (scope !== 'alle' || past.length === 0 || round >= 6) break;
    const oldest = past.reduce((min, hour) => (hour.dag < min ? hour.dag : min), today);
    if (days !== 0 && oldest < shiftDay(today, -days)) {
      days = 0;
      reply = await get('statistik', { dage: 0, timer: scope });
      continue;
    }
    try {
      if ((await saveDays(keys, found, stored, known.unreadable, today)) === 0) break;
    } catch (error) {
      if (error?.status !== 409) break;
    }
    reply = await get('statistik', { dage: days, timer: scope });
  }
  const dayMap = new Map([...stored].map(([dag, entry]) => [dag, entry.value]));
  for (const hour of opened) {
    const day = dayMap.get(hour.dag) ?? emptyDay(hour.dag);
    if (!dayMap.has(hour.dag)) dayMap.set(hour.dag, day);
    addHour(day, hour.time, hour.taeller);
  }
  const now = localOf(reply.tid);
  const today = dayMap.get(now.dag) ?? emptyDay(now.dag);
  dayMap.set(now.dag, today);
  addHour(today, now.time, reply.nu?.taeller ?? {});
  return {
    ...base,
    now: reply.tid,
    today: now.dag,
    hour: now.time,
    minutes: reply.minutter ?? [],
    actions: reply.handlinger ?? {},
    publishes: reply.udgivelser ?? [],
    days: dayMap,
    failed,
    ready: true,
  };
}

export async function replaceKey() {
  const keys = await statsKeys();
  const reply = await get('statistik', { dage: 0, timer: 'alle' });
  const { opened, spare } = await openHours(keys, reply.timer ?? []);
  return registerKey(
    keys,
    [...opened, ...spare].map(hour => hour.id),
  );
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

const CSV_SOURCES = [
  'instagram',
  'facebook',
  'tiktok',
  'google',
  'soeg',
  'ai',
  'ek',
  'linkedin',
  'youtube',
  'reddit',
  'direkte',
  'andet',
];
const CSV_PAGES = ['forside', 'kort', 'indeks', 'wrapped'];
const CSV_USES = [
  'kort',
  'spil-fang',
  'spil-slange',
  'spil-ost',
  'spil-vende',
  'spil-brud',
  'sang',
  'quiz',
  'disco',
  'spil-flugt',
  'sol',
  'flere',
  'kiosk',
];
const CSV_ACTIONS = ['bedom', 'stemmer', 'spil', 'tilmeldinger', 'samtykker'];

const cell = value => {
  const text = String(value);
  return /[",\n\r]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
};

export async function statsCsv() {
  const model = await loadStats({ days: 0 });
  if (!model.ready)
    throw Object.assign(new Error('laast'), {
      shown: model.mismatch ? 'Nøglen passer ikke. Se Statistik.' : 'Lås op med Face ID først.',
    });
  const names = [...new Set([...model.days.keys(), ...Object.keys(model.actions)])]
    .filter(isDay)
    .sort();
  const head = [
    'Dato',
    'Besøg',
    'Sidevisninger',
    ...CSV_SOURCES.map(key => `Kilde_${key}`),
    'Telefon',
    'Computer',
    ...CSV_PAGES.map(key => `Side_${key}`),
    ...CSV_USES.map(key => `Brug_${key}`),
    ...CSV_ACTIONS.map(key => `Handling_${key}`),
  ];
  const rows = names.map(dag => {
    const counts = model.days.get(dag)?.taeller ?? blank();
    const actions = own(model.actions, dag) ? model.actions[dag] : {};
    return [
      dag,
      ...[
        total(counts, 'besoeg'),
        total(counts, 'side'),
        ...CSV_SOURCES.map(key => counts.kilde?.[key]),
        counts.enhed?.telefon,
        counts.enhed?.computer,
        ...CSV_PAGES.map(key => counts.side?.[key]),
        ...CSV_USES.map(key => counts.brug?.[key]),
        ...CSV_ACTIONS.map(key => actions?.[key]),
      ].map(whole),
    ];
  });
  return {
    text: [head, ...rows].map(row => row.map(cell).join(',')).join('\r\n') + '\r\n',
    days: rows.length,
    first: names[0] ?? null,
  };
}
