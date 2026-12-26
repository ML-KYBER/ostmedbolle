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

const BUNS = 6;

const otherBun = than => {
  let number;
  do number = 1 + Math.floor(Math.random() * BUNS);
  while (number === than);
  return number;
};

const showAddress = () => {
  const address = document.querySelector('.sti');
  let path = location.pathname;
  try {
    path = decodeURIComponent(path);
  } catch {}
  address.querySelector('code').textContent = path;
  address.hidden = false;
};

const wobble = button =>
  button.animate(
    [
      { transform: 'none' },
      { transform: 'rotate(-10deg)' },
      { transform: 'rotate(8deg)' },
      { transform: 'none' },
    ],
    { duration: 400 },
  ).finished;

// The bun rolls out to the left and another one rolls in from the right.
const swap = async (button, nextBun) => {
  const rollOut = button.animate(
    [{ transform: 'none' }, { transform: 'translateX(-80vw) rotate(-600deg)' }],
    { duration: 700, easing: 'cubic-bezier(.5,0,.9,.6)', fill: 'forwards' },
  );
  await rollOut.finished;
  nextBun();
  const rollIn = button.animate(
    [{ transform: 'translateX(80vw) rotate(600deg)' }, { transform: 'none' }],
    { duration: 1000, easing: 'cubic-bezier(.2,.8,.3,1)' },
  );
  rollOut.cancel();
  await rollIn.finished;
};

const setupBun = () => {
  const button = document.querySelector('.nul');
  const image = button.querySelector('img');
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  let bun = otherBun(0);
  let busy = !still.matches;
  const showBun = () => (image.src = `/assets/bun-${bun}.svg`);
  showBun();
  if (busy)
    button.addEventListener(
      'animationend',
      () => {
        busy = false;
      },
      { once: true },
    );

  button.addEventListener('click', async () => {
    if (busy) return;
    busy = true;
    if (still.matches) await wobble(button);
    else
      await swap(button, () => {
        bun = otherBun(bun);
        showBun();
      });
    busy = false;
  });
};

document.addEventListener('DOMContentLoaded', () => {
  setupBun();
  showAddress();
});
