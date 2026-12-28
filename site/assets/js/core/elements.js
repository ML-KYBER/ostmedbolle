export const byId = id => document.getElementById(id);

const SVG = 'http://www.w3.org/2000/svg';

export const make = (tag, className, text) => {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (text != null) el.textContent = text;
  return el;
};

const complete = (el, attributes, children) => {
  for (const [name, value] of Object.entries(attributes)) el.setAttribute(name, value);
  el.append(...children);
  return el;
};

export const makeHtml = (tag, attributes = {}, ...children) =>
  complete(document.createElement(tag), attributes, children);

export const makeSvg = (tag, attributes = {}, ...children) =>
  complete(document.createElementNS(SVG, tag), attributes, children);

export const addSvg = (parent, ...shape) => {
  const el = makeSvg(...shape);
  parent.append(el);
  return el;
};

export const makeSymbol = (href, attributes, place) =>
  makeSvg('svg', attributes, makeSvg('use', { href, ...place }));

/** A stylesheet that is fetched when it is needed. A failed one leaves no link behind. */
export const addStylesheet = href =>
  new Promise((resolve, reject) => {
    const link = makeHtml('link', { rel: 'stylesheet', href });
    link.onload = () => resolve(link);
    link.onerror = () => {
      link.remove();
      reject(new Error(`stylesheet ${href}`));
    };
    document.head.append(link);
  });

/** The sheet with the town's drawings, under the number the page itself asks for it by. */
export const townSheet = () =>
  document.querySelector('use[href*="gade.svg"]')?.getAttribute('href').split('#')[0] ??
  '/assets/gade.svg?v=13';
