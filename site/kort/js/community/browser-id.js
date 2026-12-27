import { storage } from '../../../assets/js/core/storage.js';

const KEY = 'bmo-enhed';

const isCode = value => typeof value === 'string' && /^[0-9a-f]{64}$/.test(value);

const makeCode = () =>
  [...crypto.getRandomValues(new Uint8Array(32))]
    .map(byte => byte.toString(16).padStart(2, '0'))
    .join('');

let unsavedCode = null;

/** A code the browser makes up for itself. It lets a visitor change a rating or move a vote. */
export const browserId = () => {
  const saved = storage.read(KEY);
  if (isCode(saved) && !unsavedCode) return saved;
  const code = unsavedCode ?? makeCode();
  if (!isCode(saved)) storage.write(KEY, code);
  unsavedCode = storage.read(KEY) === code ? null : code;
  return code;
};

const unsaved = new Map();

/** What the visitor has rated and voted for. It is saved only beside the code it belongs to. */
export const ownMarks = {
  read: key => (unsaved.has(key) ? unsaved.get(key) : storage.read(key)),
  write: (key, value) => {
    const code = browserId();
    unsaved.set(key, value);
    if (storage.read(KEY) !== code) return;
    storage.write(key, value);
    if (storage.get(key) === JSON.stringify(value)) unsaved.delete(key);
  },
  /** False when what was written lasts only until the map is left. */
  isKept: key => !unsaved.has(key),
};
