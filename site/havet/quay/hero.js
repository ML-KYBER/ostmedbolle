import { makeSvg } from '../../assets/js/core/elements.js';

export const FIGURE = { width: 140, height: 151 };

const part = (id, attributes) =>
  makeSvg('use', { href: `/assets/gade.svg?v=12#${id}`, ...attributes });

export const createHero = hat => {
  const leg = (x, side) =>
    part('ben', { x, y: 104.5, width: 33, height: 48, class: `bolle-ben ${side}` });
  const figure = part('bollenaut', { x: 0, y: 0, width: 140, height: 150 });
  const body = makeSvg('g', { class: 'bolle-krop' }, figure);
  const box = { viewBox: '0 0 140 151', 'aria-hidden': 'true', class: 'bolle' };
  const node = makeSvg('svg', box, leg(38, 'v'), leg(69, 'h'), body);

  let worn = null;
  const setHat = id => {
    worn?.remove();
    worn = id ? part(`hat-${id}`, { x: 0, y: -70, width: 140, height: 220 }) : null;
    if (worn) body.append(worn);
  };
  setHat(hat);
  return { node, setHat };
};
