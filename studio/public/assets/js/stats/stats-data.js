import { get, post } from '../core/api-client.js';
import { encode } from '../core/base64url.js';
import { signers, statsKeys } from '../keys/e2e-keys.js';
import {
  addHour,
  blank,
  copyDay,
  emptyDay,
  isDay,
  localOf,
  own,
  shiftDay,
  total,
  trimHosts,
  whole,
} from './stats-counts.js';
import { openDays, openHours, sealDay } from './stats-boxes.js';

const BATCH = 20;
const BODY_MAX = 40000;

export async function registerKey(keys, behold = []) {
  const pk = encode(keys.publicKey);
  const sig = encode(await signers().ed(`bmo-stat/v1/noegle|${pk}`));
  return post('statistik-noegle', { pk, sig, behold });
}

const saveMessage = (days, hourIds) =>
  `bmo-stat/v1/gem|${days.map(day => `${day.dag}.${day.rev}.${day.boks}`).join(',')}|${hourIds.join(',')}`;

async function saveDays(keys, found, stored, unreadable, today) {
  const grouped = new Map();
  for (const [hour, counted] of [
    ...found.opened.map(entry => [entry, true]),
    ...found.spare.map(entry => [entry, false]),
  ]) {
    if (hour.dag >= today || unreadable.has(hour.dag)) continue;
    if (!grouped.has(hour.dag)) grouped.set(hour.dag, { hours: [], ids: [] });
    const group = grouped.get(hour.dag);
    if (counted) group.hours.push(hour);
    group.ids.push(hour.id);
  }
  let days = [];
  let hourIds = [];
  let size = 0;
  const send = async () => {
    if (days.length === 0) return;
    const sig = encode(await signers().ed(saveMessage(days, hourIds)));
    await post('statistik-gem', { dage: days, timer: hourIds, sig });
    days = [];
    hourIds = [];
    size = 0;
  };
  for (const date of [...grouped.keys()].sort()) {
    const { hours, ids } = grouped.get(date);
    const before = stored.get(date);
    const value = before ? copyDay(before.value) : emptyDay(date);
    for (const hour of hours) addHour(value, hour.time, hour.taeller);
    const box = await sealDay(keys, trimHosts(value));
    const cost = box.length + 40 + ids.length * 12;
    if (days.length >= BATCH || (days.length > 0 && size + cost > BODY_MAX)) await send();
    days.push({ dag: date, rev: before?.rev ?? 0, boks: box });
    hourIds.push(...ids);
    size += cost;
  }
  await send();
  return grouped.size;
}

const latestOf = reply => ({
  now: reply.tid,
  minutes: reply.minutter ?? [],
  actions: reply.handlinger ?? {},
  publishes: reply.udgivelser ?? [],
});

async function foldPastHours(keys, first, { days, scope }) {
  let reply = first;
  let span = days;
  for (let round = 0; ; round += 1) {
    const found = await openHours(keys, reply.timer);
    const known = await openDays(keys, reply.dage);
    const result = {
      reply,
      opened: found.opened,
      stored: known.days,
      failed: found.failed + known.failed,
    };
    const today = localOf(reply.tid).dag;
    const past = [...found.opened, ...found.spare].filter(hour => hour.dag < today);
    if (scope !== 'alle' || past.length === 0 || round >= 6) return result;
    const oldest = past.reduce((min, hour) => (hour.dag < min ? hour.dag : min), today);
    if (span !== 0 && oldest < shiftDay(today, -span)) {
      span = 0;
      reply = await get('statistik', { dage: 0, timer: scope });
      continue;
    }
    try {
      if ((await saveDays(keys, found, known.days, known.unreadable, today)) === 0) return result;
    } catch (error) {
      if (error?.status !== 409) return result;
    }
    reply = await get('statistik', { dage: span, timer: scope });
  }
}

function dayMapOf(stored, opened, now, running) {
  const dayMap = new Map([...stored].map(([date, entry]) => [date, entry.value]));
  for (const hour of opened) {
    const day = dayMap.get(hour.dag) ?? emptyDay(hour.dag);
    if (!dayMap.has(hour.dag)) dayMap.set(hour.dag, day);
    addHour(day, hour.time, hour.taeller);
  }
  const today = dayMap.get(now.dag) ?? emptyDay(now.dag);
  dayMap.set(now.dag, today);
  addHour(today, now.time, running);
  return dayMap;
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
  const base = { ...latestOf(reply), today: localOf(reply.tid).dag, current: reply.nu };
  const mine = encode(keys.publicKey);
  if (!reply.klar || !reply.noegle) {
    await registerKey(keys);
    reply = await get('statistik', { dage: days, timer: scope });
  }
  if (reply.noegle !== mine) return { ...base, mismatch: true, keys };
  const folded = await foldPastHours(keys, reply, { days, scope });
  const now = localOf(folded.reply.tid);
  const running = folded.reply.nu?.taeller ?? {};
  return {
    ...base,
    ...latestOf(folded.reply),
    today: now.dag,
    hour: now.time,
    days: dayMapOf(folded.stored, folded.opened, now, running),
    failed: folded.failed,
    ready: true,
  };
}

/** Puts the team's key back on the server. What only another key opens is gone. */
export async function replaceKey() {
  const keys = await statsKeys();
  const reply = await get('statistik', { dage: 0, timer: 'alle' });
  const { opened, spare } = await openHours(keys, reply.timer ?? []);
  return registerKey(
    keys,
    [...opened, ...spare].map(hour => hour.id),
  );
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
