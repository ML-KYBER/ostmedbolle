import { addSvg, makeHtml, makeSymbol } from '../core/elements.js';

const SIZES = {
  wimpel: [24, 32],
  festhat: [30, 44],
  'fyrvaerk-a': [160, 160],
  'fyrvaerk-b': [160, 160],
  tonde: [120, 150],
  fastelavnsbolle: [40, 34],
  fastelavnsris: [70, 150],
  paaskelilje: [50, 90],
  'paaskelilje-lukket': [50, 90],
  paaskeaeg: [28, 36],
  baal: [170, 150],
  'baal-ild': [170, 150],
  gnist: [10, 10],
};

export const COLORS = ['#FF632C', '#FFB43F', '#7CC8F2', '#FF9AC8'];

export const box = (className, parent) => {
  const element = makeHtml('div', { class: className, 'aria-hidden': 'true' });
  parent.append(element);
  return element;
};

export const iconsFrom = art => (parent, id, className) => {
  const [width, height] = SIZES[id];
  const svg = makeSymbol(`${art}#${id}`, { viewBox: `0 0 ${width} ${height}`, class: className });
  parent.append(svg);
  return svg;
};

export const drawing = (street, className, width, height) =>
  addSvg(street, 'svg', { class: `kal-ting ${className}`, viewBox: `0 0 ${width} ${height}` });

export const line = (svg, d, look) =>
  addSvg(svg, 'path', { d, fill: 'none', stroke: 'var(--blaek)', ...look });

export const place = (element, [x, y, width, height], turn = 0) => {
  element.style.left = `${x.toFixed(1)}px`;
  element.style.top = `${y.toFixed(1)}px`;
  element.style.width = `${width.toFixed(1)}px`;
  element.style.height = `${height.toFixed(1)}px`;
  if (turn) element.style.rotate = `${turn}deg`;
};

export const tint = (element, color) => element.style.setProperty('--kal-a', color);
