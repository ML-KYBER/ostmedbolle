import { decode, encode } from '../core/base64url.js';
import { utf8 } from '../keys/bytes.js';
import { VERSION, addCounts, blank, copyDay, isCounts, localOf } from './stats-counts.js';

const PAD = 256;

const subtle = () => globalThis.crypto.subtle;
const readText = bytes => new TextDecoder('utf-8', { fatal: true }).decode(bytes);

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

export async function openHours(keys, rows) {
  const opened = [];
  const spare = [];
  const tags = new Set();
  let failed = 0;
  for (const row of rows) {
    let counts;
    try {
      counts = await openHour(keys, row);
    } catch {
      failed += 1;
      continue;
    }
    const tag = row.boks.slice(0, 44);
    const hour = { id: row.id, t: row.t, ...localOf(row.t), taeller: counts };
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

export async function sealDay(keys, value) {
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

export async function openDays(keys, rows) {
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
