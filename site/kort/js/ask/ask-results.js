import { steder } from '../places/place-data.js';
import { distanceInMeters, openingStatus, openingStatusText } from '../places/places.js';
import { actions } from '../core/state.js';
import {
  createBunImage,
  createButton,
  createElement,
  formatDate,
  formatLongDistance,
  formatPrice,
  formatScore,
} from '../core/helpers.js';

const DIMENSION_LABELS = { kaffe: 'kaffe', sodt: 'sødt', smor: 'smør' };

const subtitleFor = (place, q, position) => {
  const visit = place.besog[0],
    items = [place.by];
  if (
    (q.sort.startsWith('pris') || q.where.some(rule => rule.field === 'pris')) &&
    visit.pris != null
  )
    items.push(formatPrice(visit.pris));
  if (DIMENSION_LABELS[q.sort] && visit[q.sort] != null)
    items.push(`${DIMENSION_LABELS[q.sort]} ${formatScore(visit[q.sort])}`);
  if (q.sort === 'nyeste') items.push(formatDate(visit.dato));
  if (q.openNow) items.push(openingStatusText(openingStatus(place), true));
  if (q.near && position) items.push(formatLongDistance(distanceInMeters(position, place)));
  return items.join(', ');
};

export const createResultRow = (index, q, position) => {
  const place = steder[index],
    item = createElement('li'),
    button = createButton('rad'),
    name = createElement('span', 'nv'),
    score = place.besog[0].bmo;
  name.append(
    createElement('b', null, place.navn),
    createElement('small', null, subtitleFor(place, q, position)),
  );
  button.append(
    createBunImage(place.bun, 44, 31),
    name,
    createElement('span', 'pt', score != null ? formatScore(score) : '?'),
  );
  button.addEventListener('click', e => actions.openPlace(index, true, e.detail === 0));
  item.append(button);
  return item;
};
