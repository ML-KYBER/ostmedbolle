import { decodeSeed, encodeSeed, hasSeed } from './bake-seed.js';

export const STORE_KEY = 'bmo-bag';

export const saveBake = bake => {
  try {
    localStorage.setItem(STORE_KEY, encodeSeed(bake));
  } catch {
    return false;
  }
  return true;
};

export const storedBake = () => {
  try {
    const value = localStorage.getItem(STORE_KEY);
    return value && hasSeed(value) ? decodeSeed(value) : null;
  } catch {
    return null;
  }
};
