import { TIERS } from './standings.js';
import { createElement, placeUrl } from './format.js';

export { createElement };

export function createMedal(tier) {
  if (!tier) return createElement('span', 'medalje ingen', 'Ingen');
  const key = tier === 'sølv' ? 'soelv' : tier;
  return createElement(
    'span',
    `medalje ${key}`,
    tier.charAt(0).toLocaleUpperCase('da') + tier.slice(1),
  );
}

export function createTally(row) {
  const wrap = createElement('span', 'moenter');
  for (const tier of TIERS) {
    if (!row.tally[tier]) continue;
    const key = tier === 'sølv' ? 'soelv' : tier;
    wrap.append(createElement('span', `medalje ${key}`, `${row.tally[tier]} ${tier}`));
  }
  if (!row.total) wrap.append(createElement('span', 'medalje ingen', 'Ingen'));
  return wrap;
}

export function createPlaceLink(place, text) {
  const link = createElement('a', 'stedlink', place.navn);
  link.href = placeUrl(place.slug);
  const wrap = createElement('span', 'sted');
  wrap.append(link, createElement('small', null, text));
  return wrap;
}
