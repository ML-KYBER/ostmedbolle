import { RATING_API } from '../kort/js/community/api.js';

export const DEFAULT_MIN_RATINGS = 5;

export async function fetchVisitorRatings() {
  const entries = new Map();
  try {
    const response = await fetch(RATING_API, { cache: 'no-store' });
    if (!response.ok) return entries;
    const data = await response.json();
    if (Number.isInteger(data.fra)) entries.min = data.fra;
    for (const [slug, [count, score]] of Object.entries(data.steder ?? {}))
      entries.set(slug, { count, score });
  } catch {}
  return entries;
}
