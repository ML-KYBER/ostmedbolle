import { make } from '../assets/js/core/elements.js';
import { oneDecimal } from '../assets/js/core/text.js';
import { createChange } from './dom.js';

const PIXELS_PER_SECOND = 70;

const createItem = ticker => {
  const item = make('li', 'tape-post');
  item.append(make('b', null, ticker.symbol), make('span', 'tape-kurs', oneDecimal(ticker.kurs)));
  if (ticker.change) item.append(createChange(ticker.change));
  return item;
};

const createList = (tickers, hidden) => {
  const list = make('ul', 'tape-liste');
  list.append(...tickers.map(createItem));
  if (hidden) list.setAttribute('aria-hidden', 'true');
  return list;
};

export function renderTicker(host, tickers, controls) {
  const track = make('div', 'tape-spor');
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
  const button = make('button', 'tape-knap', 'Pause');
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
