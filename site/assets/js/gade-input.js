const inside = (event, selector) =>
  event.target instanceof Element && event.target.closest(selector);

export function setupStreetInput(town) {
  const { section, prev, next, calm, coarse, blocked } = town;
  let cooldown = 0;
  let wheelTimer = 0;
  section.addEventListener(
    'wheel',
    event => {
      if (calm || coarse.matches || event.ctrlKey) return;
      if (Math.abs(event.deltaX) > Math.abs(event.deltaY)) return;
      if (event.target.closest('dialog, .nyhed, .privat')) return;
      if (blocked()) return;
      const anchors = town.anchors();
      const dy = event.deltaY;
      const p = town.position();
      if (dy < 0 && p <= anchors[0] + 1) return;
      if (dy > 0 && p >= anchors[town.last] - 1) return;
      event.preventDefault();
      event.stopPropagation();
      const now = performance.now();
      if (event.deltaMode !== 0 || Math.abs(dy) >= 40) {
        if (now - cooldown < 380) return;
        cooldown = now;
        clearTimeout(wheelTimer);
        town.stepHouse(Math.sign(dy));
        return;
      }
      town.driveTo(Math.min(anchors[town.last], Math.max(anchors[0], p + dy * 1.1)));
      clearTimeout(wheelTimer);
      wheelTimer = setTimeout(() => town.goTo(town.nearest(town.targetP())), 160);
    },
    { passive: false },
  );

  addEventListener('keydown', event => {
    if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return;
    if (blocked()) return;
    if (inside(event, 'input, textarea, select, [contenteditable], dialog, .nyhed, .privat'))
      return;
    const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
    const direction = { ArrowRight: 1, ArrowLeft: -1, d: 1, a: -1 }[key];
    if (direction) {
      event.preventDefault();
      town.stepHouse(direction);
    } else if (key === 'Home' || key === 'End') {
      event.preventDefault();
      town.goTo(key === 'Home' ? 0 : town.last);
    } else if (key === 'ArrowDown' || (key === 'Enter' && !inside(event, 'a, button, summary'))) {
      event.preventDefault();
      town.stepIn();
    }
  });

  prev.addEventListener('click', () => !blocked() && town.stepHouse(-1));
  next.addEventListener('click', () => !blocked() && town.stepHouse(1));
}
