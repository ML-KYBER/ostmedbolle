import { createChange, createElement } from './dom.js';
import { formatScore } from './format.js';

const PIXELS_PER_SECOND = 70;

const createItem = ticker => {
  const item = createElement('li', 'tape-post');
  item.append(
    createElement('b', null, ticker.symbol),
    createElement('span', 'tape-kurs', formatScore(ticker.kurs)),
  );
  if (ticker.change) item.append(createChange(ticker.change));
  return item;
};

const createList = (tickers, hidden) => {
  const list = createElement('ul', 'tape-liste');
  list.append(...tickers.map(createItem));
  if (hidden) list.setAttribute('aria-hidden', 'true');
  return list;
};

export function renderTicker(host, tickers, controls) {
  const track = createElement('div', 'tape-spor');
  track.append(createList(tickers, false), createList(tickers, true));
  host.replaceChildren(track);
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let animation = null;
  let held = false;
  const stop = () => {
    animation?.cancel();
    animation = null;
  };
  const start = () => {
    stop();
    const width = track.firstElementChild.getBoundingClientRect().width;
    if (reduced.matches || !width) return;
    animation = track.animate([{ transform: 'translateX(0)' }, { transform: 'translateX(-50%)' }], {
      duration: (width / PIXELS_PER_SECOND) * 1000,
      iterations: Infinity,
    });
    if (held) animation.pause();
  };
  const button = createElement('button', 'tape-knap', 'Pause');
  button.type = 'button';
  button.setAttribute('aria-pressed', 'false');
  button.addEventListener('click', () => {
    held = !held;
    button.setAttribute('aria-pressed', String(held));
    button.textContent = held ? 'Kør' : 'Pause';
    if (held) animation?.pause();
    else animation?.play();
  });
  controls.prepend(button);
  const pause = () => animation?.pause();
  const resume = () => {
    if (!held) animation?.play();
  };
  host.addEventListener('mouseenter', pause);
  host.addEventListener('mouseleave', () => {
    if (!host.matches(':focus-within')) resume();
  });
  host.addEventListener('focusin', pause);
  host.addEventListener('focusout', () => {
    if (!host.matches(':hover')) resume();
  });
  reduced.addEventListener('change', start);
  start();
  if (document.fonts) document.fonts.ready.then(start);
}
