(() => {
  const root = document.documentElement;
  if (root.classList.contains('js') || !('IntersectionObserver' in window)) return;
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const items = [...document.querySelectorAll('main > :not(.hero)')];
  const settle = item => {
    item.classList.remove('side-in', 'side-vist');
    item.style.removeProperty('transition-delay');
  };
  const io = new IntersectionObserver(entries => {
    entries
      .filter(entry => entry.isIntersecting)
      .forEach((entry, order) => {
        const item = entry.target;
        item.style.setProperty('transition-delay', `${order * 60}ms`);
        item.classList.add('side-vist');
        item.addEventListener('transitionend', event => {
          if (event.target === item && event.propertyName === 'opacity') settle(item);
        });
        io.unobserve(item);
      });
  });
  for (const item of items) {
    item.classList.add('side-in');
    io.observe(item);
  }
})();
