import { oneDecimal } from '../../../assets/js/core/text.js';
import { stationer } from './place-data.js';
import { locationOf, showPlace } from './places.js';
import {
  createBunImage,
  createButton,
  createElement,
  normalizeSearchText,
} from '../core/helpers.js';

const createScore = place => {
  if (place.besog) {
    const { bmo } = place.besog[0];
    return createElement('span', 'pt', bmo != null ? oneDecimal(bmo) : '?');
  }
  const score = createElement('span', 'pt folk-pt');
  score.append(createElement('span', 'sr', 'Folkets score '), createElement('span'));
  score.hidden = true;
  return score;
};

const rowClass = place => {
  if (place.lukket) return 'rad lukket-rad';
  return place.besog ? 'rad' : 'rad bleg';
};

export const createRow = place => {
  const item = createElement('li');
  const button = createButton(rowClass(place));
  const name = createElement('span', 'nv');
  const subtitle = createElement(
    'small',
    null,
    place.lukket ? `${place.by}, lukket` : locationOf(place),
  );
  name.append(createElement('b', null, place.navn), subtitle);
  const score = createScore(place);
  button.append(createBunImage(place.bun, 44, 31), name, score);
  button.addEventListener('click', e => showPlace(place, true, e.detail === 0));
  item.append(button);
  const station = place.besog ? stationer[place.st?.[0]]?.navn : place.st?.[0];
  const searchText = normalizeSearchText(
    [
      place.navn,
      locationOf(place),
      station ?? '',
      place.lukket ? 'lukket' : '',
      ...(place.besog ?? []).map(visit => visit.ostetype || ''),
    ].join(' '),
  );
  return { place, item, button, subtitle, score, distance: 0, searchText };
};
