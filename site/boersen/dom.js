import { changeParts } from './format.js';

const SVG_NAMESPACE = 'http://www.w3.org/2000/svg';

export const createElement = (tag, className, text) => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  return node;
};

export const addElement = (parent, tag, className, text) => {
  const node = createElement(tag, className, text);
  parent.append(node);
  return node;
};

export const createSvg = (tag, attributes, parent, text) => {
  const node = document.createElementNS(SVG_NAMESPACE, tag);
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
  if (text != null) node.textContent = text;
  parent?.append(node);
  return node;
};

export const createChange = change => {
  const { direction, arrow, text } = changeParts(change);
  const node = createElement('span', `aendring ${direction}`);
  if (arrow) node.append(createElement('span', 'pil', arrow), ` ${text}`);
  else node.textContent = text;
  return node;
};
