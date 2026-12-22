const MARK = 'ude';
const MOVERS = '.univers-kort > li, .gade-klippe, .spil-ost .skive, [data-bevaeg]';

export function watchMovers(strip, onMove) {
  const watched = new WeakSet();
  const seen = new IntersectionObserver(
    entries => {
      for (const { target, isIntersecting } of entries) {
        target.classList.toggle(MARK, !isIntersecting);
        onMove(target, !isIntersecting);
      }
    },
    { root: strip, rootMargin: '0px 50% 0px 50%' },
  );
  const take = node => {
    if (node.nodeType !== 1) return;
    for (const hit of [node, ...node.querySelectorAll(MOVERS)]) {
      if (watched.has(hit) || !hit.matches(MOVERS)) continue;
      watched.add(hit);
      seen.observe(hit);
    }
  };
  take(strip);
  const added = new MutationObserver(records =>
    records.forEach(record => record.addedNodes.forEach(take)),
  );
  added.observe(strip, { childList: true, subtree: true });
  return {
    dispose() {
      seen.disconnect();
      added.disconnect();
      for (const hit of strip.querySelectorAll(`.${MARK}`)) hit.classList.remove(MARK);
    },
  };
}

export function stillLamps(section) {
  const root = document.documentElement;
  const sign = () => ['dark', 'dawn', 'dusk'].map(name => root.classList.contains(name)).join();
  let last = sign();
  const lamps = () => section.querySelectorAll('.pynt.lygte');
  const still = () => {
    for (const lamp of lamps()) {
      if (!lamp.getAnimations().length && getComputedStyle(lamp).animationName !== 'none')
        lamp.classList.add('stille');
    }
  };
  const ended = event => event.target.matches?.('.pynt.lygte') && still();
  const light = new MutationObserver(() => {
    if (sign() === last) return;
    last = sign();
    for (const lamp of lamps()) lamp.classList.remove('stille');
  });
  light.observe(root, { attributes: true, attributeFilter: ['class'] });
  section.addEventListener('animationend', ended);
  still();
  return {
    dispose() {
      light.disconnect();
      section.removeEventListener('animationend', ended);
      for (const lamp of lamps()) lamp.classList.remove('stille');
    },
  };
}
