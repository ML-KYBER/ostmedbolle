const SVG = 'http://www.w3.org/2000/svg';

export const make = (tag, className, text) => {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (text !== undefined) el.textContent = text;
  return el;
};

export const makeSvg = (tag, attributes = {}) => {
  const el = document.createElementNS(SVG, tag);
  for (const [name, value] of Object.entries(attributes)) el.setAttribute(name, value);
  return el;
};

export const makeSymbol = (href, attributes, place) => {
  const svg = makeSvg('svg', attributes);
  svg.append(makeSvg('use', { href, ...place }));
  return svg;
};
