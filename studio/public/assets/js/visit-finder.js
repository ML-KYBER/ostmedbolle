import { get } from './api-client.js';

const WORKERS = 8;
const PLACE_ID = /^[0-9a-f]{16}$/;
const known = new Map();

async function search(placeId, visitId) {
  const { sted } = await get('sted', { id: placeId });
  for (const visit of sted.besog) known.set(visit.id, sted.id);
  const visit = sted.besog.find(item => item.id === visitId);
  return visit ? { place: sted, visit } : null;
}

async function tryFirst(placeId, visitId) {
  if (!PLACE_ID.test(placeId ?? '')) return null;
  try {
    return await search(placeId, visitId);
  } catch (error) {
    if (error.status === 404) return null;
    throw error;
  }
}

export async function findVisit(visitId, hint, alive) {
  const first = known.get(visitId) ?? hint;
  const direct = await tryFirst(first, visitId);
  if (direct) return direct;
  const [{ steder }, home] = await Promise.all([
    get('steder'),
    get('hjem').catch(() => null),
  ]);
  const latest = home?.tal?.seneste?.navn ?? null;
  const order = [
    ...steder.filter(place => place.navn === latest),
    ...steder.filter(place => place.navn !== latest),
  ].filter(place => place.id !== first);
  let next = 0;
  let found = null;
  let failed = false;
  async function worker() {
    while (found === null && alive() && next < order.length) {
      const place = order[next];
      next += 1;
      try {
        const hit = await search(place.id, visitId);
        if (hit) found = hit;
      } catch (error) {
        failed ||= error.status !== 404;
      }
    }
  }
  await Promise.all(Array.from({ length: WORKERS }, worker));
  if (found === null && failed) throw new Error('net');
  return found;
}
