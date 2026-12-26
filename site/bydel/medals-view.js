import { make } from '../assets/js/core/elements.js';
import { placeUrl } from '../boersen/format.js';
import { TIERS } from './standings.js';

const classOf = tier => (tier === 'sølv' ? 'soelv' : tier);

export function createMedal(tier) {
  if (!tier) return make('span', 'medalje ingen', 'Ingen');
  return make(
    'span',
    `medalje ${classOf(tier)}`,
    tier.charAt(0).toLocaleUpperCase('da') + tier.slice(1),
  );
}

export function createTally(row) {
  const wrap = make('span', 'moenter');
  for (const tier of TIERS) {
    if (!row.tally[tier]) continue;
    wrap.append(make('span', `medalje ${classOf(tier)}`, `${row.tally[tier]} ${tier}`));
  }
  if (!row.total) wrap.append(make('span', 'medalje ingen', 'Ingen'));
  return wrap;
}

export function createPlaceLink(place, text) {
  const link = make('a', 'stedlink', place.navn);
  link.href = placeUrl(place.slug);
  const wrap = make('span', 'sted');
  wrap.append(link, make('small', null, text));
  return wrap;
}
