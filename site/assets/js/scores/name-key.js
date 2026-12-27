import { storage } from '../core/storage.js';
import { foldName, sameName, validName } from './name-rules.js';

const MAX_NAMES = 3;

const KEY_ITEM = 'bmo-navnekode';
const NAMES_ITEM = 'bmo-navne';
const LAST_ITEM = 'bmo-navn';
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const KEY_SHAPE = new RegExp(`^[${ALPHABET}]{16}$`);

const memory = { key: null, names: null };

export function makeKey() {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, byte => ALPHABET[byte & 31]).join('');
}

export const normalizeKey = value => String(value).toUpperCase().replace(/[\s-]/g, '');

export const validKey = key => typeof key === 'string' && KEY_SHAPE.test(key);

export const showKey = key => key.replace(/(.{4})(?=.)/g, '$1-');

export function storedKey() {
  if (memory.key) return memory.key;
  const key = normalizeKey(storage.get(KEY_ITEM) || '');
  return validKey(key) ? key : null;
}

function cleanNames(list) {
  const names = [];
  if (!Array.isArray(list)) return names;
  for (const name of list) {
    if (names.length < MAX_NAMES && validName(name) && !names.some(own => sameName(own, name)))
      names.push(name);
  }
  return names;
}

export function ownNames() {
  if (memory.names) return memory.names;
  return cleanNames(storage.read(NAMES_ITEM));
}

export function lastName() {
  const name = storage.get(LAST_ITEM) || '';
  return validName(name) ? name : '';
}

function persist(key, names) {
  memory.key = names.length ? key : null;
  memory.names = names;
  if (names.length) {
    storage.set(KEY_ITEM, key);
    storage.write(NAMES_ITEM, names);
  } else {
    storage.remove(KEY_ITEM);
    storage.remove(NAMES_ITEM);
  }
}

/** Kept before it is sent: when the answer is lost, the name may be ours under this key. */
export function keepKey(key) {
  memory.key = key;
  storage.set(KEY_ITEM, key);
}

export function dropUnusedKey() {
  if (!ownNames().length) persist(null, []);
}

export function rememberName(key, name) {
  const names = ownNames();
  if (!names.some(own => sameName(own, name))) names.push(name);
  persist(key, cleanNames(names));
  storage.set(LAST_ITEM, name);
}

export function rememberRecovered(key, names) {
  const own = cleanNames(names);
  persist(key, own);
  if (own.length) storage.set(LAST_ITEM, own[0]);
  return own;
}

export function forgetName(name) {
  const key = storedKey();
  const names = ownNames().filter(own => foldName(own) !== foldName(name));
  if (key) persist(key, names);
  if (sameName(lastName(), name)) storage.remove(LAST_ITEM);
  return names;
}
