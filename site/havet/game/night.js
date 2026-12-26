import { storage } from '../../assets/js/core/storage.js';

const KEY = 'bmo-mode';

export const isNight = () => document.documentElement.classList.contains('dark');

export const setNight = on => {
  storage.set(KEY, on ? 'dark' : 'light');
  dispatchEvent(new StorageEvent('storage', { key: KEY }));
};
