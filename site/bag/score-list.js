import { SCORE_LABELS, formatScore } from './bake/compare.js';
import { el } from './dom.js';

export const createScoreList = scores => {
  const list = el('dl', 'mini');
  for (const [label, key] of SCORE_LABELS) {
    const cell = el('div', key === 'total' ? 'i-alt' : null);
    cell.append(el('dt', null, label), el('dd', null, formatScore(scores[key])));
    list.append(cell);
  }
  return list;
};

export const createMapLink = place => {
  const link = el('a', 'knap lys', 'Se på kortet');
  link.href = `/kort/#${place.slug}`;
  link.setAttribute('aria-label', `Se ${place.name} på kortet`);
  return link;
};
