const VISITED = 'bmo-gade';
const SPOT = 'bmo-gade-x';

const read = (storage, key) => {
  try {
    return storage.getItem(key);
  } catch (error) {
    return null;
  }
};
const write = (storage, key, value) => {
  try {
    storage.setItem(key, value);
  } catch (error) {}
};

export const stopKey = stop => stop.getAttribute('href') || stop.dataset.gade;

export const visitedKeys = () => {
  try {
    const seen = JSON.parse(read(localStorage, VISITED));
    return Array.isArray(seen) ? seen.map(key => (key === '#nyhed' ? '#kiosk' : key)) : [];
  } catch (error) {
    return [];
  }
};

export const markVisited = stop => {
  const key = stopKey(stop);
  const seen = visitedKeys();
  if (!seen.includes(key)) write(localStorage, VISITED, JSON.stringify([...seen, key]));
};

export const savedSpot = last => {
  const spot = read(sessionStorage, SPOT);
  return spot !== null && +spot >= 0 && +spot <= last ? +spot : -1;
};

export const saveSpot = index => write(sessionStorage, SPOT, String(index));
