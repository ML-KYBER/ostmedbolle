import { COPENHAGEN_CENTRE } from '../../../assets/js/places/geography.js';
import { query } from '../core/page.js';

const ANSWERED = ['load', 'render', 'idle', 'moveend'];
const ZOOM = 13;

export const createStillMap = () => {
  const { lon, lat } = COPENHAGEN_CENTRE;
  const canvas = document.createElement('canvas');
  const answers = {
    getCenter: () => ({ lng: lon, lat }),
    getZoom: () => ZOOM,
    getBounds: () => ({ contains: () => true }),
    getContainer: () => query('#kort'),
    getCanvas: () => canvas,
    isMoving: () => false,
    once: (type, answer) => {
      if (ANSWERED.includes(type)) setTimeout(answer);
    },
  };
  return new Proxy(answers, { get: (map, name) => map[name] ?? (() => undefined) });
};
