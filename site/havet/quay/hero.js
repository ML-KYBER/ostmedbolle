const SVG = 'http://www.w3.org/2000/svg';

export const FIGURE = { width: 140, height: 151 };

const part = (id, attributes, className) => {
  const use = document.createElementNS(SVG, 'use');
  use.setAttribute('href', `/assets/gade.svg?v=12#${id}`);
  for (const [name, value] of Object.entries(attributes)) use.setAttribute(name, value);
  if (className) use.setAttribute('class', className);
  return use;
};

export const createHero = hat => {
  const node = document.createElementNS(SVG, 'svg'),
    body = document.createElementNS(SVG, 'g');
  node.setAttribute('viewBox', '0 0 140 151');
  node.setAttribute('aria-hidden', 'true');
  node.setAttribute('class', 'bolle');
  body.setAttribute('class', 'bolle-krop');
  const leg = (x, side) => part('ben', { x, y: 104.5, width: 33, height: 48 }, `bolle-ben ${side}`);
  body.append(part('bollenaut', { x: 0, y: 0, width: 140, height: 150 }));
  node.append(leg(38, 'v'), leg(69, 'h'), body);

  let worn = null;
  const setHat = id => {
    worn?.remove();
    worn = id ? part(`hat-${id}`, { x: 0, y: -70, width: 140, height: 220 }) : null;
    if (worn) body.append(worn);
  };
  setHat(hat);
  return { node, setHat };
};
