const themeMeta = document.querySelector('meta[name="theme-color"]');
const lightColor = themeMeta ? themeMeta.content : '';
const followTheme = () => {
  let dark = false;
  try {
    dark = localStorage.getItem('bmo-mode') === 'dark';
  } catch {}
  document.documentElement.classList.toggle('dark', dark);
  if (themeMeta) themeMeta.content = dark ? '#141B2F' : lightColor;
};
followTheme();
addEventListener('storage', e => {
  if (e.key === 'bmo-mode' || e.key === null) followTheme();
});
addEventListener('pageshow', e => {
  if (e.persisted) followTheme();
});

document.addEventListener('DOMContentLoaded', () => {
  const zero = document.querySelector('.nul'),
    img = zero.querySelector('img'),
    address = document.querySelector('.sti');
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const pickOther = than => {
    let number;
    do number = 1 + Math.floor(Math.random() * 6);
    while (number === than);
    return number;
  };
  let bun = pickOther(0),
    busy = !still.matches;
  img.src = `/assets/bun-${bun}.svg`;
  if (busy)
    zero.addEventListener(
      'animationend',
      () => {
        busy = false;
      },
      { once: true },
    );

  let path = location.pathname;
  try {
    path = decodeURIComponent(path);
  } catch {}
  address.querySelector('code').textContent = path;
  address.hidden = false;

  zero.addEventListener('click', async () => {
    if (busy) return;
    busy = true;
    if (still.matches) {
      await zero.animate(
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
    const rollOut = zero.animate(
      [{ transform: 'none' }, { transform: 'translateX(-80vw) rotate(-600deg)' }],
      { duration: 700, easing: 'cubic-bezier(.5,0,.9,.6)', fill: 'forwards' },
    );
    await rollOut.finished;
    bun = pickOther(bun);
    img.src = `/assets/bun-${bun}.svg`;
    const rollIn = zero.animate(
      [{ transform: 'translateX(80vw) rotate(600deg)' }, { transform: 'none' }],
      { duration: 1000, easing: 'cubic-bezier(.2,.8,.3,1)' },
    );
    rollOut.cancel();
    await rollIn.finished;
    busy = false;
  });
});
