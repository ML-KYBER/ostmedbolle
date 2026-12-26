import { make } from '../../../assets/js/core/elements.js';
import { oneDecimal } from '../../../assets/js/core/text.js';
import { stationer } from '../../../assets/js/places/place-data.js';
import { createBunImage, createButton } from '../core/parts.js';
import { normalizeSearchText } from '../core/words.js';
import { locationOf, showPlace } from './places.js';

const createScore = place => {
  if (place.besog) {
    const { bmo } = place.besog[0];
    return make('span', 'pt', bmo != null ? oneDecimal(bmo) : '?');
  }
  const score = make('span', 'pt folk-pt');
  score.append(make('span', 'sr', 'Folkets score '), make('span'));
  score.hidden = true;
  return score;
};

const rowClass = place => {
  if (place.lukket) return 'rad lukket-rad';
  return place.besog ? 'rad' : 'rad bleg';
};

export const createRow = place => {
  const item = make('li');
  const button = createButton(rowClass(place));
  const name = make('span', 'nv');
  const subtitle = make('small', null, place.lukket ? `${place.by}, lukket` : locationOf(place));
  name.append(make('b', null, place.navn), subtitle);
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
