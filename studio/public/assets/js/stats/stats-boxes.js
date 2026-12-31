import { decode, encode } from '../core/base64url.js';
import { concat, randomBytes, utf8, wipe } from '../keys/bytes.js';
import { x25519Private, x25519Public } from '../keys/hybrid-wrap.js';
import { VERSION, addCounts, blank, copyDay, isCounts, localOf } from './stats-counts.js';

const PAD = 256;

const subtle = () => globalThis.crypto.subtle;
const readText = bytes => new TextDecoder('utf-8', { fatal: true }).decode(bytes);

/** The key of one hour, out of the key agreement between the box and the team. */
async function hourKey(privateKey, theirs, epk, publicKey, usage) {
  const peer = await subtle().importKey('raw', theirs, { name: 'X25519' }, false, []);
  const shared = new Uint8Array(
    await subtle().deriveBits({ name: 'X25519', public: peer }, privateKey, 256),
  );
  const base = await subtle().importKey('raw', shared, 'HKDF', false, ['deriveKey']);
  wipe(shared);
  return subtle().deriveKey(
    { name: 'HKDF', hash: 'SHA-256', salt: concat(epk, publicKey), info: utf8('bmo-stat/v1') },
    base,
    { name: 'AES-GCM', length: 256 },
    false,
    [usage],
  );
}

const hourParams = (iv, t) => ({
  name: 'AES-GCM',
  iv,
  additionalData: utf8(`bmo-stat/v1|${t}`),
});

/** Spaces fill the box up to a whole number of blocks, so its size says little. */
function padded(value) {
  const text = utf8(JSON.stringify(value));
  const out = new Uint8Array(Math.ceil((text.length + 1) / PAD) * PAD).fill(32);
  out.set(text);
  return out;
}

/** The same box as the server makes, for an hour that moves to a new key. */
export async function sealHour(publicKey, t, counts) {
  const raw = randomBytes(32);
  const own = await x25519Private(raw);
  wipe(raw);
  const epk = await x25519Public(own);
  const key = await hourKey(own, publicKey, epk, publicKey, 'encrypt');
  const iv = randomBytes(12);
  const plain = padded({ v: VERSION, t, taeller: counts });
  const sealed = new Uint8Array(await subtle().encrypt(hourParams(iv, t), key, plain));
  return encode(concat(Uint8Array.of(VERSION), epk, iv, sealed));
}

async function openHour(keys, row) {
  const box = decode(row.boks);
  if (box.length < 61 || box[0] !== VERSION) throw new Error('boks');
  const epk = box.slice(1, 33);
  const key = await hourKey(keys.privateKey, epk, epk, keys.publicKey, 'decrypt');
  const params = hourParams(box.subarray(33, 45), row.t);
  const plain = await subtle().decrypt(params, key, box.subarray(45));
  const value = JSON.parse(readText(new Uint8Array(plain)));
  if (value?.v !== VERSION || value.t !== row.t || !isCounts(value.taeller))
    throw new Error('boks');
  return addCounts(blank(), value.taeller);
}

/** A box that is there twice counts once. The copies are `spare`. */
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

async function sealDayBytes(keys, dag, plain) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const sealed = new Uint8Array(
    await subtle().encrypt(
      { name: 'AES-GCM', iv, additionalData: utf8(dayAad(dag, keys.nr)) },
      keys.dayKey,
      plain,
    ),
  );
  const box = new Uint8Array(14 + sealed.length);
  box[0] = VERSION;
  box[1] = keys.nr;
  box.set(iv, 2);
  box.set(sealed, 14);
  return encode(box);
}

export const sealDay = (keys, value) => sealDayBytes(keys, value.dag, padded(value));

async function openDayBytes(keys, row) {
  const box = decode(row.boks);
  if (box.length < 30 || box[0] !== VERSION || box[1] !== keys.nr) throw new Error('boks');
  const plain = await subtle().decrypt(
    { name: 'AES-GCM', iv: box.subarray(2, 14), additionalData: utf8(dayAad(row.dag, box[1])) },
    keys.dayKey,
    box.subarray(14),
  );
  return new Uint8Array(plain);
}

/** The same bytes under the new key, whatever is in them. */
export const moveDay = async (before, keys, row) =>
  sealDayBytes(keys, row.dag, await openDayBytes(before, row));

async function openDay(keys, row) {
  const value = JSON.parse(readText(await openDayBytes(keys, row)));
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
