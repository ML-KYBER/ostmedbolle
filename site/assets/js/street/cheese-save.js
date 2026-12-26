import { storage } from '../core/storage.js';

const KEY = 'bmo-by-ost';
const DAY = 'bmo-by-ost-dag';

export const readTaken = () => {
  const list = storage.read(KEY);
  return new Set(Array.isArray(list) ? list.filter(item => typeof item === 'string') : []);
};

export const saveTaken = taken => storage.write(KEY, [...taken]);

export const shipCame = () => {
  if (!storage.read('bmo-hav')?.done?.ost) return false;
  const now = new Date();
  const today = [now.getFullYear(), now.getMonth() + 1, now.getDate()]
    .map(part => String(part).padStart(2, '0'))
    .join('-');
  const seen = storage.get(DAY);
  if (seen && seen >= today) return false;
  if (seen) storage.set(KEY, '[]');
  storage.set(DAY, today);
  return Boolean(seen);
};
