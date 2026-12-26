import { make } from '../assets/js/core/elements.js';

export const animateIn = (node, delay = 0, tilt = 0) => {
  node.classList.add('ind');
  node.style.setProperty('--d', delay);
  if (tilt) node.style.setProperty('--r', `${tilt}deg`);
  return node;
};

export const animated = (tag, className, text, delay, tilt) =>
  animateIn(make(tag, className, text), delay, tilt);

// A part given as a list is set in bold.
export const sentence = (delay, ...parts) => {
  const paragraph = animateIn(make('p', 'tekst'), delay);
  paragraph.append(...parts.map(part => (Array.isArray(part) ? make('b', null, part[0]) : part)));
  return paragraph;
};

export const bunImage = (number, className) => {
  const image = make('img', className);
  image.src = `../assets/bun-${number}.svg`;
  image.alt = '';
  return image;
};

export const decoration = (number, x, y, size, angle, seconds) => {
  const image = bunImage(number, 'pynt');
  image.style.left = `${x}%`;
  image.style.top = `${y}%`;
  image.style.setProperty('--s', `${size}cqw`);
  image.style.setProperty('--a', `${angle}deg`);
  image.style.setProperty('--t', `${seconds}s`);
  return image;
};

export const barColumn = ({ highlighted, valueTag, value, height, order, label }) => {
  const column = make('div', highlighted ? 'max' : null);
  const bar = make('i');
  bar.style.setProperty('--h', `${height}%`);
  bar.style.setProperty('--d', order);
  column.append(make(valueTag, null, String(value)), bar, make('small', null, label));
  return column;
};

export const linkButton = (label, href, secondary) => {
  const link = make('a', secondary ? 'knap alt' : 'knap', label);
  link.href = href;
  return link;
};
