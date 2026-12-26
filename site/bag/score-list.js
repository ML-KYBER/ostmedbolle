import { make } from '../assets/js/core/elements.js';
import { oneDecimal } from '../assets/js/core/text.js';
import { SCORE_LABELS } from './bake/compare.js';

export const createScoreList = scores => {
  const list = make('dl', 'mini');
  for (const [label, key] of SCORE_LABELS) {
    const cell = make('div', key === 'total' ? 'i-alt' : null);
    cell.append(make('dt', null, label), make('dd', null, oneDecimal(scores[key])));
    list.append(cell);
  }
  return list;
};

export const createMapLink = place => {
  const link = make('a', 'knap lys', 'Se på kortet');
  link.href = `/kort/#${place.slug}`;
  link.setAttribute('aria-label', `Se ${place.name} på kortet`);
  return link;
};
