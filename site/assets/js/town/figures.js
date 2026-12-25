const SVG_NS = 'http://www.w3.org/2000/svg';

export const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

export const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

export function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

export function sheetHref() {
  const known = document.querySelector('use[href*="gade.svg"]')?.getAttribute('href');
  return known ? known.split('#')[0] : '/assets/gade.svg?v=12';
}

export function symbol(href, viewBox, className) {
  const svg = document.createElementNS(SVG_NS, 'svg');
  if (className) svg.setAttribute('class', className);
  svg.setAttribute('viewBox', viewBox);
  const use = document.createElementNS(SVG_NS, 'use');
  use.setAttribute('href', href);
  svg.append(use);
  return svg;
}

export function townSymbol(id, viewBox, className) {
  const svg = symbol(`${sheetHref()}#${id}`, viewBox, className);
  svg.setAttribute('aria-hidden', 'true');
  return svg;
}

export function streetLayer() {
  const strip = document.querySelector('.gade-strip');
  if (!strip) return null;
  let layer = strip.querySelector('.by-figurer');
  if (!layer) {
    layer = el('div', 'by-figurer');
    strip.append(layer);
  }
  return layer;
}
