try {
  if (localStorage.getItem('bmo-mode') === 'dark') {
    document.documentElement.classList.add('dark');
    document.querySelector('meta[name="theme-color"]').content = '#141B2F';
  }
} catch (e) {}

document.addEventListener('DOMContentLoaded', () => {
  const nul = document.querySelector('.nul'),
    img = nul.querySelector('img'),
    sti = document.querySelector('.sti');
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const pick = not => {
    let n;
    do n = 1 + Math.floor(Math.random() * 6);
    while (n === not);
    return n;
  };
  let bun = pick(0),
    busy = !still.matches;
  img.src = `/assets/bun-${bun}.svg`;
  if (busy)
    nul.addEventListener(
      'animationend',
      () => {
        busy = false;
      },
      { once: true },
    );

  let path = location.pathname;
  try {
    path = decodeURIComponent(path);
  } catch (e) {}
  sti.querySelector('code').textContent = path;
  sti.hidden = false;

  nul.addEventListener('click', async () => {
    if (busy) return;
    busy = true;
    if (still.matches) {
      await nul.animate(
        [
          { transform: 'none' },
          { transform: 'rotate(-10deg)' },
          { transform: 'rotate(8deg)' },
          { transform: 'none' },
        ],
        { duration: 400 },
      ).finished;
      busy = false;
      return;
    }
    const ud = nul.animate(
      [{ transform: 'none' }, { transform: 'translateX(-80vw) rotate(-600deg)' }],
      { duration: 700, easing: 'cubic-bezier(.5,0,.9,.6)', fill: 'forwards' },
    );
    await ud.finished;
    bun = pick(bun);
    img.src = `/assets/bun-${bun}.svg`;
    const ind = nul.animate(
      [{ transform: 'translateX(80vw) rotate(600deg)' }, { transform: 'none' }],
      { duration: 1000, easing: 'cubic-bezier(.2,.8,.3,1)' },
    );
    ud.cancel();
    await ind.finished;
    busy = false;
  });
});
