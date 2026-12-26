import { makeSvg, makeSymbol, townSheet } from '../core/elements.js';

const HAT_PLACE = { x: '0', y: '-70', width: '140', height: '220' };

export const bodyPart = (name, x, y, width, height) =>
  makeSvg('use', { href: `${townSheet()}#${name}`, x, y, width, height });

export const hatToWear = id =>
  makeSvg('use', { class: 'hat', href: `${townSheet()}#hat-${id}`, ...HAT_PLACE });

export const hatOnShelf = (id, viewBox) =>
  makeSymbol(
    `${townSheet()}#hat-${id}`,
    { viewBox, class: 'kiosk-hylde-hat', 'aria-hidden': 'true' },
    HAT_PLACE,
  );

export const cheeseSlice = className =>
  makeSymbol(`${townSheet()}#ostskive`, {
    viewBox: '0 0 48 48',
    'aria-hidden': 'true',
    class: className,
  });
