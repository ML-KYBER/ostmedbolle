// One stop in the tab order for a whole group: the arrow keys move between its members.
export const setTabStop = (items, stop) =>
  items.forEach(item => item.setAttribute('tabindex', item === stop ? '0' : '-1'));

export const keyTarget = (items, index, key, steps) => {
  if (key === 'Home') return items[0];
  if (key === 'End') return items.at(-1);
  return items[index + (steps[key] ?? 0)];
};
