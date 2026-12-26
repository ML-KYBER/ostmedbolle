import { storage, tabStorage } from '../core/storage.js';

const VISITED = 'bmo-gade';
const SPOT = 'bmo-gade-x';

export const stopKey = stop => stop.getAttribute('href') || stop.dataset.gade;

export const visitedKeys = () => {
  const seen = storage.read(VISITED);
  return Array.isArray(seen) ? seen.map(key => (key === '#nyhed' ? '#kiosk' : key)) : [];
};

export const markVisited = stop => {
  const key = stopKey(stop);
  const seen = visitedKeys();
  if (!seen.includes(key)) storage.write(VISITED, [...seen, key]);
};

export const savedSpot = last => {
  const spot = tabStorage.get(SPOT);
  return spot !== null && +spot >= 0 && +spot <= last ? +spot : -1;
};

export const saveSpot = index => tabStorage.set(SPOT, String(index));
