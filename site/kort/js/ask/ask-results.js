import { make } from '../../../assets/js/core/elements.js';
import { distanceInMeters } from '../../../assets/js/places/geography.js';
import { openingStatus, openingStatusText } from '../../../assets/js/places/opening-hours.js';
import { longDate, oneDecimal } from '../../../assets/js/core/text.js';
import { steder } from '../../../assets/js/places/place-data.js';
import { formatLongDistance, formatPrice } from '../core/words.js';
import { createBunImage, createButton } from '../core/parts.js';
import { actions } from '../core/state.js';

const DIMENSION_LABELS = { kaffe: 'kaffe', sodt: 'sødt', smor: 'smør' };

const subtitleFor = (place, query, position) => {
  const visit = place.besog[0];
  const items = [place.by];
  if (
    (query.sort.startsWith('pris') || query.where.some(rule => rule.field === 'pris')) &&
    visit.pris != null
  )
    items.push(formatPrice(visit.pris));
  if (DIMENSION_LABELS[query.sort] && visit[query.sort] != null)
    items.push(`${DIMENSION_LABELS[query.sort]} ${oneDecimal(visit[query.sort])}`);
  if (query.sort === 'nyeste') items.push(longDate(visit.dato));
  if (query.openNow) items.push(openingStatusText(openingStatus(place), true));
  if (query.near && position) items.push(formatLongDistance(distanceInMeters(position, place)));
  return items.join(', ');
};

export const createResultRow = (index, query, position) => {
  const place = steder[index];
  const item = make('li');
  const button = createButton('rad');
  const name = make('span', 'nv');
  const score = place.besog[0].bmo;
  name.append(
    make('b', null, place.navn),
    make('small', null, subtitleFor(place, query, position)),
  );
  button.append(
    createBunImage(place.bun, 44, 31),
    name,
    make('span', 'pt', score != null ? oneDecimal(score) : '?'),
  );
  button.addEventListener('click', e => actions.openPlace(index, true, e.detail === 0));
  item.append(button);
  return item;
};
