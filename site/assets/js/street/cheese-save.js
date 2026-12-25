import { storage } from '../core/utils.js';

const KEY = 'bmo-by-ost';
const DAY = 'bmo-by-ost-dag';

export const readTaken = () => {
  try {
    const list = JSON.parse(storage.get(KEY));
    return new Set(Array.isArray(list) ? list.filter(item => typeof item === 'string') : []);
  } catch (error) {
    return new Set();
  }
};
export const saveTaken = taken => storage.set(KEY, JSON.stringify([...taken]));

export const shipCame = () => {
  try {
    if (!JSON.parse(storage.get('bmo-hav'))?.done?.ost) return false;
  } catch (error) {
    return false;
  }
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
