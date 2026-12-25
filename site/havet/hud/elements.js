export const byId = id => document.getElementById(id);

export const make = (tag, className, text) => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
};

export const onTap = (target, action) => {
  let tapped = -1000;
  target.addEventListener('pointerup', event => {
    if (event.isPrimary) return;
    tapped = performance.now();
    action(event);
  });
  target.addEventListener('click', event => {
    if (performance.now() - tapped > 400) action(event);
  });
};

export const holdsHorn = (button, onAction) => {
  button.addEventListener('pointerdown', event => {
    if (event.button > 0) return;
    onAction('horn', { down: true });
  });
  for (const kind of ['pointerup', 'pointercancel', 'pointerleave'])
    button.addEventListener(kind, () => onAction('horn-op'));
};
