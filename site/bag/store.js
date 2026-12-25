import { decodeSeed, encodeSeed, hasSeed } from './bake/seed.js';

const STORE_KEY = 'bmo-bag';

export const saveBake = bake => {
  try {
    localStorage.setItem(STORE_KEY, encodeSeed(bake));
  } catch {}
};

export const storedBake = () => {
  try {
    const value = localStorage.getItem(STORE_KEY);
    return value && hasSeed(value) ? decodeSeed(value) : null;
  } catch {
    return null;
  }
};
