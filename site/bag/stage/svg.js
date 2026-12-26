import { makeSvg } from '../../assets/js/core/elements.js';

export const SPRITE = `${new URL('../bageri.svg', import.meta.url).pathname}?v=2`;

export const APPRENTICE_ORIGIN = { x: 70, y: 156 };
export const BAKER_ORIGIN = { x: 60, y: 118 };

export const use = (id, attributes = {}) =>
  makeSvg('use', { href: `${SPRITE}#${id}`, ...attributes });

export const placeFigure = (group, spot, origin) =>
  group.setAttribute(
    'transform',
    `translate(${spot.x - origin.x * spot.scale} ${spot.y - origin.y * spot.scale}) scale(${spot.scale})`,
  );
