export const createReadout = (space, name) => {
  const node = document.createElement('div');
  node.className = `bageri-tal bageri-tal-${name}`;
  node.setAttribute('aria-hidden', 'true');
  node.hidden = true;
  space.root.append(node);
  let spot = null;

  const place = () => {
    if (!spot) return;
    const at = space.toRoot(spot.x, spot.y);
    node.style.left = `${at.x.toFixed(1)}px`;
    node.style.top = `${at.y.toFixed(1)}px`;
  };

  return {
    show: (text, x, y) => {
      spot = { x, y };
      node.textContent = text;
      node.hidden = false;
      place();
    },
    place,
    hide: () => {
      node.hidden = true;
    },
    dispose: () => node.remove(),
  };
};
