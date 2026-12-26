import { storage } from '../assets/js/core/storage.js';
import { decodeSeed, encodeSeed, hasSeed } from './bake/seed.js';

const STORE_KEY = 'bmo-bag';

export const saveBake = bake => storage.set(STORE_KEY, encodeSeed(bake));

export const storedBake = () => {
  const value = storage.get(STORE_KEY);
  return value && hasSeed(value) ? decodeSeed(value) : null;
};
