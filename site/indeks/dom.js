const SVG = 'http://www.w3.org/2000/svg';

export const byId = id => document.getElementById(id);

export const element = (tag, className, text) => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  return node;
};

export const svgElement = (tag, attributes = {}, text) => {
  const node = document.createElementNS(SVG, tag);
  for (const name in attributes) node.setAttribute(name, attributes[name]);
  if (text != null) node.textContent = text;
  return node;
};

export const fill = (node, ...parts) =>
  node.replaceChildren(
    ...parts.map(part => (Array.isArray(part) ? element(part[0], null, part[1]) : part)),
  );

export const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
