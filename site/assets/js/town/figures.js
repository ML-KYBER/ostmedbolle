import { make, makeSymbol, townSheet } from '../core/elements.js';

export const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

export const townSymbol = (id, attributes) =>
  makeSymbol(`${townSheet()}#${id}`, { ...attributes, 'aria-hidden': 'true' });

export function streetLayer() {
  const strip = document.querySelector('.gade-strip');
  if (!strip) return null;
  let layer = strip.querySelector('.by-figurer');
  if (!layer) {
    layer = make('div', 'by-figurer');
    strip.append(layer);
  }
  return layer;
}
