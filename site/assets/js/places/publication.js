// A key the team has replaced stands as [key, root] and counts for the list with that root only.
export const TEAM_KEYS = { 1: 'qMCbWFh7cmuM2Lwp71o5DHisQX3AaxRijOxZ88D0XMw' };

const HASH = /^[0-9a-f]{64}$/;
const TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const BASE64URL = /^[A-Za-z0-9_-]+$/;
const ADDRESS = /^https?:\/\/\S+$/;
const NUMBERS = ['bolle', 'smor', 'ost', 'kaffe', 'sodt', 'bmo', 'kit', 'pris', 'prisKit'];
const encoder = new TextEncoder();

const toHex = bytes => Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');

const fromHex = text => Uint8Array.from(text.match(/../g), pair => parseInt(pair, 16));

const fromBase64Url = text => {
  if (!BASE64URL.test(text)) return new Uint8Array();
  const base64 = text.replace(/-/g, '+').replace(/_/g, '/');
  try {
    return Uint8Array.from(atob(base64.padEnd(Math.ceil(base64.length / 4) * 4, '=')), char =>
      char.charCodeAt(0),
    );
  } catch {
    return new Uint8Array();
  }
};

const concat = parts => {
  const bytes = new Uint8Array(parts.reduce((size, part) => size + part.length, 0));
  let offset = 0;
  for (const part of parts) {
    bytes.set(part, offset);
    offset += part.length;
  }
  return bytes;
};

const sha256 = async (subtle, ...parts) =>
  new Uint8Array(await subtle.digest('SHA-256', concat(parts)));

export const leafHash = (subtle, text) => sha256(subtle, Uint8Array.of(0), encoder.encode(text));

export const merkleRoot = async (subtle, hashes) => {
  if (hashes.length === 0) return sha256(subtle);
  if (hashes.length === 1) return hashes[0];
  let split = 1;
  while (split * 2 < hashes.length) split *= 2;
  const [left, right] = await Promise.all([
    merkleRoot(subtle, hashes.slice(0, split)),
    merkleRoot(subtle, hashes.slice(split)),
  ]);
  return sha256(subtle, Uint8Array.of(1), left, right);
};

const isText = value => typeof value === 'string';

const isHash = value => isText(value) && HASH.test(value);

const validHead = file =>
  file?.v === 1 &&
  Number.isInteger(file.nr) &&
  file.nr >= 1 &&
  Number.isInteger(file.noegle) &&
  isText(file.tid) &&
  TIME.test(file.tid) &&
  isHash(file.rod) &&
  isHash(file.log);

const validLeaves = ({ hash, blade }) =>
  Array.isArray(hash) &&
  Array.isArray(blade) &&
  hash.length === blade.length &&
  hash.every(isHash) &&
  blade.every(isText);

const validShape = file =>
  validHead(file) && isText(file.sig?.ed25519) && isText(file.sig.mldsa87) && validLeaves(file);

const isNumberOrNull = value => value === null || Number.isFinite(value);

const isAddress = value => value === undefined || (isText(value) && ADDRESS.test(value));

const validVisit = visit =>
  isText(visit?.dato) &&
  DATE.test(visit.dato) &&
  NUMBERS.every(field => isNumberOrNull(visit[field] ?? null)) &&
  (visit.ostetype == null || isText(visit.ostetype)) &&
  (visit.link == null || isAddress(visit.link));

const validHours = hours =>
  Array.isArray(hours) &&
  hours.length === 7 &&
  hours.every(
    day =>
      Array.isArray(day) &&
      day.every(
        span =>
          Array.isArray(span) &&
          span.length === 2 &&
          Number.isInteger(span[0]) &&
          Number.isInteger(span[1]) &&
          span[0] >= 0 &&
          span[0] < span[1],
      ),
  );

const validStation = (station, stationCount) =>
  Array.isArray(station) &&
  station.length === 2 &&
  Number.isInteger(station[0]) &&
  station[0] >= 0 &&
  station[0] < stationCount &&
  Number.isFinite(station[1]);

const validName = place =>
  isText(place?.navn) &&
  place.navn.trim() !== '' &&
  isText(place.slug) &&
  SLUG.test(place.slug) &&
  isText(place.by);

const validPosition = ({ lat, lon }) =>
  Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180;

const validExtras = ({ web, menu, lukket, t, st }, stationCount) =>
  isAddress(web) &&
  isAddress(menu) &&
  (lukket === undefined || lukket === 1) &&
  (t === undefined || validHours(t)) &&
  (st === undefined || validStation(st, stationCount));

const validPlace = (place, stationCount) =>
  validName(place) &&
  validPosition(place) &&
  Array.isArray(place.besog) &&
  place.besog.length > 0 &&
  place.besog.every(validVisit) &&
  Number.isInteger(place.bun) &&
  place.bun >= 1 &&
  place.bun <= 6 &&
  validExtras(place, stationCount);

const keyFor = ({ noegle, rod }, keys) => {
  const [key, root] = [keys[noegle]].flat();
  return isText(key) && (root === undefined || root === rod) ? fromBase64Url(key) : null;
};

const checkSignature = async (subtle, key, signature, message) => {
  let publicKey;
  try {
    publicKey = await subtle.importKey('raw', key, { name: 'Ed25519' }, false, ['verify']);
  } catch (error) {
    if (error?.name === 'NotSupportedError') return false;
    throw new Error('ed25519', { cause: error });
  }
  if (!(await subtle.verify({ name: 'Ed25519' }, publicKey, signature, message)))
    throw new Error('ed25519');
  return true;
};

export const verifyPublication = async (
  text,
  { keys = TEAM_KEYS, oldest = 1, stationCount = Infinity, subtle = globalThis.crypto.subtle } = {},
) => {
  const file = JSON.parse(text);
  if (!validShape(file)) throw new Error('form');
  if (file.nr < oldest) throw new Error('gammel');
  const key = keyFor(file, keys);
  if (!key) throw new Error('noegle');
  const signature = fromBase64Url(file.sig.ed25519);
  if (signature.length !== 64) throw new Error('ed25519');
  const message = encoder.encode(
    ['bmo-studio/v1/udgivet', file.nr, file.tid, file.noegle, file.rod, file.log].join('\n'),
  );
  const signed = await checkSignature(subtle, key, signature, message);
  if (toHex(await merkleRoot(subtle, file.hash.map(fromHex))) !== file.rod) throw new Error('rod');
  const hashes = await Promise.all(file.blade.map(leaf => leafHash(subtle, leaf)));
  const places = [];
  const slugs = new Set();
  file.blade.forEach((leaf, index) => {
    if (toHex(hashes[index]) !== file.hash[index]) return;
    let place;
    try {
      place = JSON.parse(leaf);
    } catch {
      return;
    }
    if (!validPlace(place, stationCount) || slugs.has(place.slug)) return;
    slugs.add(place.slug);
    places.push(place);
  });
  if (!places.length) throw new Error('tom');
  return {
    places,
    nr: file.nr,
    tid: file.tid,
    noegle: file.noegle,
    signed,
    dropped: file.blade.length - places.length,
  };
};
