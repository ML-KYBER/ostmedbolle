import { tabStorage } from '../core/storage.js';

const FROM_SEA = 'bmo-fra-havet';

/** Marks this visit in the browser's history, so the back button leads to the barrier. */
export const rememberBarrier = () => history.replaceState({ ...history.state, harbour: 1 }, '');

/** Tells once whether the visitor has just come home from the sea; `kept` when the page was asleep. */
export const comesFromSea = (kept = false) => {
  const sailedHome = tabStorage.get(FROM_SEA) === '1';
  tabStorage.remove(FROM_SEA);
  const { harbour, ...rest } = history.state ?? {};
  if (!harbour) return sailedHome;
  history.replaceState(rest, '');
  const [visit] = performance.getEntriesByType('navigation');
  return sailedHome || kept || visit?.type === 'back_forward';
};
