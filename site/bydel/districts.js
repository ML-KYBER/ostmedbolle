import { ABROAD, sectorOf } from '../assets/js/places/geography.js';
import { inOrder } from '../assets/js/core/numbers.js';

export const labelOf = name => (name === ABROAD ? 'Verden' : name);

export const slugOf = name =>
  labelOf(name)
    .toLowerCase()
    .replace(/æ/g, 'ae')
    .replace(/ø/g, 'oe')
    .replace(/å/g, 'aa')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

const latestWith = (visits, field) =>
  visits.filter(visit => visit[field] != null).sort((a, b) => inOrder(b.dato, a.dato))[0] ?? null;

const toEntry = place => {
  const latestScore = latestWith(place.besog, 'bmo');
  const latestPrice = latestWith(place.besog, 'pris');
  const dates = place.besog.map(visit => visit.dato).sort();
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

export function collectDistricts(places) {
  const groups = new Map();
  for (const place of places) {
    if (!place.besog.length) continue;
    const name = sectorOf(place);
    if (!groups.has(name)) groups.set(name, []);
    groups.get(name).push(toEntry(place));
  }
  return [...groups].map(([name, entries]) => ({ name, label: labelOf(name), places: entries }));
}
