const SVG_NAMESPACE = 'http://www.w3.org/2000/svg';

export const createElement = (tag, className, text) => {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text != null) element.textContent = text;
  return element;
};

export const createSvg = (tag, attributes = {}, text) => {
  const element = document.createElementNS(SVG_NAMESPACE, tag);
  for (const name in attributes) element.setAttribute(name, attributes[name]);
  if (text != null) element.textContent = text;
  return element;
};

export const animateIn = (node, delay = 0, tilt = 0) => {
  node.classList.add('ind');
  node.style.setProperty('--d', delay);
  if (tilt) node.style.setProperty('--r', `${tilt}deg`);
  return node;
};

export const animated = (tag, className, text, delay, tilt) =>
  animateIn(createElement(tag, className, text), delay, tilt);

// A part given as a list is set in bold.
export const sentence = (delay, ...parts) => {
  const paragraph = animateIn(createElement('p', 'tekst'), delay);
  paragraph.append(
    ...parts.map(part => (Array.isArray(part) ? createElement('b', null, part[0]) : part)),
  );
  return paragraph;
};

export const bunImage = (number, className) => {
  const image = createElement('img', className);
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
  const column = createElement('div', highlighted ? 'max' : null);
  const bar = createElement('i');
  bar.style.setProperty('--h', `${height}%`);
  bar.style.setProperty('--d', order);
  column.append(
    createElement(valueTag, null, String(value)),
    bar,
    createElement('small', null, label),
  );
  return column;
};

export const linkButton = (label, href, secondary) => {
  const link = createElement('a', secondary ? 'knap alt' : 'knap', label);
  link.href = href;
  return link;
};
