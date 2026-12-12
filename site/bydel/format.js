export const createElement = (tag, className, text) => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  return node;
};

export const formatKurs = value => value.toFixed(1).replace('.', ',');

export const formatKr = value =>
  `${Number.isInteger(value) ? value : value.toFixed(1).replace('.', ',')} kr.`;

export const placeUrl = slug => `/kort/#${slug}`;
