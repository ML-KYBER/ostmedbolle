import { symbolUse } from '../game/art.js';

export const SVG = 'http://www.w3.org/2000/svg';

export const el = (tag, attributes = {}, ...children) => {
  const node = document.createElement(tag);
  for (const [name, value] of Object.entries(attributes)) {
    if (value === null || value === undefined || value === false) continue;
    if (name.startsWith('on')) node.addEventListener(name.slice(2), value);
    else node.setAttribute(name, value === true ? '' : value);
  }
  node.append(
    ...children.filter(child => child !== null && child !== undefined && child !== false),
  );
  return node;
};

export const svg = (tag, attributes = {}, ...children) => {
  const node = document.createElementNS(SVG, tag);
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
  node.append(...children);
  return node;
};

export const drawing = (sheet, id, className = '') =>
  el('span', { class: `tegning ${className}`.trim(), 'aria-hidden': 'true' }, symbolUse(sheet, id));

export const button = (label, onclick, className = '') =>
  el('button', { type: 'button', class: `kn ${className}`.trim(), onclick }, label);

export const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
