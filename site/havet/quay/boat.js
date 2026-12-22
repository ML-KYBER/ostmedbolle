import { symbolUse } from '../game/art.js';
import { PLAIN } from '../game/economy.js';

export const BOAT_BOX = { x: 1530, y: 506, width: 340, height: 330 };
export const SEAT = { x: 82, y: 120, width: 108, height: 116 };

export const boatIds = (wear = PLAIN) => ({
  back: ['mast', `sejl-${wear.sail}`, `vimpel-${wear.pennant}`],
  front: [wear.hull, ...(wear.figure === 'ingen' ? [] : [`figur-${wear.figure}`])],
});

export const boatParts = wear => {
  const { back, front } = boatIds(wear);
  return [...back, ...front].map(id => ({ id, sheet: 'kaj', ...BOAT_BOX, layer: 'foran' }));
};

const layer = id => {
  const kind = id.startsWith('sejl-') ? ' baad-sejl' : '';
  return symbolUse('kaj', id, `baad-del${kind}`);
};

export const boatLayers = wear => {
  const { back, front } = boatIds(wear);
  return { back: back.map(layer), front: front.map(layer) };
};
