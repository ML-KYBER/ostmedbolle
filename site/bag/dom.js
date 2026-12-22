export const el = (tag, className, text) => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  return node;
};

export const byId = id => document.getElementById(id);

export const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

export const frames = () =>
  new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
