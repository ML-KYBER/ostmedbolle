const GAP = 8;

export const keepRoomForBox = root => {
  const reserve = box => {
    const tab = box.querySelector('.dialogue-navn');
    const above = tab ? Math.max(0, -tab.offsetTop) : 0;
    const bottom = parseFloat(getComputedStyle(box).bottom) || 0;
    const room = Math.ceil(box.offsetHeight + bottom + above + GAP);
    root.style.setProperty('--boks', `max(${room}px, var(--boks-min))`);
  };
  document.addEventListener('dialogue:open', event => reserve(event.detail.element));
  document.addEventListener('dialogue:resize', event => reserve(event.detail.element));
  document.addEventListener('dialogue:close', () => root.style.setProperty('--boks', '0px'));
};
