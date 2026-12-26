import { make } from '../assets/js/core/elements.js';
import { changeParts } from './format.js';

export const addElement = (parent, tag, className, text) => {
  const node = make(tag, className, text);
  parent.append(node);
  return node;
};

export const createChange = change => {
  const { direction, arrow, text } = changeParts(change);
  const node = make('span', `aendring ${direction}`);
  if (arrow) node.append(make('span', 'pil', arrow), ` ${text}`);
  else node.textContent = text;
  return node;
};
