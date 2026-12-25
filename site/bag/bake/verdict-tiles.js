import { el, wait } from '../dom.js';
import { SCORE_LABELS, formatScore } from './compare.js';

const TURN_MS = 220;

export const buildTiles = list => {
  list.replaceChildren();
  return SCORE_LABELS.map(([label, key]) => {
    const tile = el('div', key === 'total' ? 'flise i-alt' : 'flise');
    tile.dataset.punkt = key;
    const face = el('dd', null, '?');
    face.setAttribute('aria-hidden', 'true');
    tile.append(el('dt', null, label), face);
    list.append(tile);
    return { tile, face, key };
  });
};

export const showScore = ({ tile, face, key }, scores) => {
  face.textContent = formatScore(scores[key]);
  face.removeAttribute('aria-hidden');
  tile.classList.remove('vender');
  tile.classList.add('vendt');
};

export const turnTile = async ({ tile }) => {
  tile.classList.add('vender');
  await wait(TURN_MS);
};
