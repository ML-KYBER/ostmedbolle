import { make } from './heist-view.js';

const SKIP_AFTER = 1200;
const STAY = 3600;
const INK = 420;
const LIFT = 600;
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

export const verdict = (seconds, hadCheese) => [
  `Du holdt i ${seconds} sekunder.`,
  hadCheese ? 'Kautionen kostede al din ost.' : 'Du havde ingen ost, så de tog kronen.',
];

const slowDown = section => {
  const moving = section
    .getAnimations({ subtree: true })
    .map(animation => [animation, animation.playbackRate]);
  for (const [animation, rate] of moving) animation.updatePlaybackRate(rate * 0.25);
  return () => {
    for (const [animation, rate] of moving) animation.updatePlaybackRate(rate);
  };
};

export async function showArrest({ section, lines, still, enter, reset }) {
  const restore = still ? () => {} : slowDown(section);
  enter();
  const grey = make('i', 'snuppet-graa');
  const layer = make('div', 'snuppet-lag');
  layer.setAttribute('aria-hidden', 'true');
  const band = make('div', 'snuppet-baand');
  const text = make('p', 'snuppet-tekst');
  text.append(...lines.map(line => make('span', '', line)));
  band.append(make('p', 'snuppet-ord', 'Snuppet!'), text);
  const ink = make('i', 'snuppet-blaek');
  layer.append(band, ink);
  document.body.append(grey, layer);

  const since = performance.now();
  await new Promise(resolve => {
    const stop = new AbortController();
    const done = () => {
      clearTimeout(timer);
      stop.abort();
      resolve();
    };
    const timer = setTimeout(done, STAY);
    const press = event => {
      if (event.altKey || event.ctrlKey || event.metaKey || event.key === 'Tab') return;
      if (event.cancelable) event.preventDefault();
      event.stopImmediatePropagation();
      if (!event.repeat && performance.now() - since > SKIP_AFTER) done();
    };
    const options = { capture: true, signal: stop.signal };
    addEventListener('keydown', press, options);
    addEventListener('pointerdown', press, options);
  });
  layer.classList.add('dunkel');
  await wait(INK);
  try {
    grey.remove();
    restore();
  } finally {
    reset();
  }
  await wait(60);
  layer.classList.add('letter');
  await wait(LIFT);
  layer.remove();
}
