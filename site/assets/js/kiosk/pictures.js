import { makeSvg, makeSymbol } from '../core/elements.js';

const HAT_PLACE = { x: '0', y: '-70', width: '140', height: '220' };

const sheet = () =>
  document.querySelector('.bollenaut use')?.getAttribute('href')?.split('#')[0] ||
  'assets/gade.svg';

export const bodyPart = (name, x, y, width, height) =>
  makeSvg('use', { href: `${sheet()}#${name}`, x, y, width, height });

export const hatToWear = id =>
  makeSvg('use', { class: 'hat', href: `${sheet()}#hat-${id}`, ...HAT_PLACE });

export const hatOnShelf = (id, viewBox) =>
  makeSymbol(
    `${sheet()}#hat-${id}`,
    { viewBox, class: 'kiosk-hylde-hat', 'aria-hidden': 'true' },
    HAT_PLACE,
  );

export const cheeseSlice = className =>
  makeSymbol(`${sheet()}#ostskive`, {
    viewBox: '0 0 48 48',
    'aria-hidden': 'true',
    class: className,
  });
