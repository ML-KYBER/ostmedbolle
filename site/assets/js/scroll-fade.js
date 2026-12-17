export function fadeWhenScrolls(scroller) {
  const update = () =>
    scroller.classList.toggle(
      'rul-ned',
      scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight > 4,
    );
  const measure = () => {
    scroller.style.setProperty('--rul-fod', getComputedStyle(scroller).paddingBottom);
    update();
  };
  const sizes = new ResizeObserver(measure);
  for (const part of [scroller, ...scroller.children]) sizes.observe(part);
  scroller.addEventListener('scroll', update, { passive: true });
  measure();
  return update;
}
