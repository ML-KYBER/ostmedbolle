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
      if (x !== undefined) spot = { x, y };
      node.textContent = text;
      node.hidden = false;
      place();
    },
    text: text => {
      node.textContent = text;
    },
    place,
    hide: () => {
      node.hidden = true;
    },
    get shown() {
      return !node.hidden;
    },
    dispose: () => node.remove(),
  };
};
