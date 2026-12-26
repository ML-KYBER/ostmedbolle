import { make } from '../assets/js/core/elements.js';

export const byId = id => document.getElementById(id);

export const fill = (node, ...parts) =>
  node.replaceChildren(
    ...parts.map(part => (Array.isArray(part) ? make(part[0], '', part[1]) : part)),
  );

export const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
