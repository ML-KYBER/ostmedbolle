import { make } from '../../assets/js/core/elements.js';
import { wait } from '../../assets/js/core/timing.js';
import { oneDecimal } from '../../assets/js/core/text.js';
import { SCORE_LABELS } from './compare.js';

const TURN_MS = 220;

export const buildTiles = list => {
  list.replaceChildren();
  return SCORE_LABELS.map(([label, key]) => {
    const tile = make('div', key === 'total' ? 'flise i-alt' : 'flise');
    tile.dataset.punkt = key;
    const face = make('dd', null, '?');
    face.setAttribute('aria-hidden', 'true');
    tile.append(make('dt', null, label), face);
    list.append(tile);
    return { tile, face, key };
  });
};

export const showScore = ({ tile, face, key }, scores) => {
  face.textContent = oneDecimal(scores[key]);
  face.removeAttribute('aria-hidden');
  tile.classList.remove('vender');
  tile.classList.add('vendt');
};

export const turnTile = async ({ tile }) => {
  tile.classList.add('vender');
  await wait(TURN_MS);
};
