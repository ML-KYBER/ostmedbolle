import { ABROAD, REST_OF_DENMARK, buildMarket, sectorOf } from '../boersen/market.js';

export const labelOf = name => (name === ABROAD ? 'Verden' : name);

export const slugOf = name =>
  labelOf(name)
    .toLowerCase()
    .replace(/æ/g, 'ae')
    .replace(/ø/g, 'oe')
    .replace(/å/g, 'aa')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

const withPlaceholderPrice = place => ({
  ...place,
  besog: place.besog.map(visit => ({ ...visit, pris: visit.pris ?? 0, bmo: visit.bmo ?? 0 })),
});

const latestWith = (visits, field) =>
  visits
    .filter(visit => visit[field] != null)
    .sort((a, b) => (a.dato < b.dato ? 1 : a.dato > b.dato ? -1 : 0))[0] ?? null;

const toEntry = place => {
  const latestScore = latestWith(place.besog, 'bmo'),
    latestPrice = latestWith(place.besog, 'pris'),
    dates = place.besog.map(visit => visit.dato).sort();
  return {
    slug: place.slug,
    navn: place.navn,
    score: latestScore?.bmo ?? null,
    pris: latestPrice?.pris ?? null,
    dato: latestScore?.dato ?? dates.at(-1) ?? null,
    first: dates[0] ?? null,
    visits: place.besog.length,
  };
};

export function collectDistricts(steder) {
  const tickers = buildMarket(steder.map(withPlaceholderPrice)).tickers,
    sectorBySlug = new Map(tickers.map(ticker => [ticker.slug, sectorOf(ticker)])),
    groups = new Map();
  for (const place of steder) {
    const name = sectorBySlug.get(place.slug);
    if (!name || !place.besog.length) continue;
    if (!groups.has(name)) groups.set(name, []);
    groups.get(name).push(toEntry(place));
  }
  return [...groups].map(([name, places]) => ({ name, label: labelOf(name), places }));
}

export { ABROAD, REST_OF_DENMARK };
