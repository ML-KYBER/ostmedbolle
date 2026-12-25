import { COPENHAGEN_CENTRE } from '../places/places.js';
import { query } from '../core/helpers.js';

const ANSWERED = ['load', 'render', 'idle', 'moveend'];
const ZOOM = 13;

export const createStillMap = () => {
  const { lon, lat } = COPENHAGEN_CENTRE,
    canvas = document.createElement('canvas'),
    answers = {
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
