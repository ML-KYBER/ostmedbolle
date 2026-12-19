import { cheeseBank } from './cheese-bank.js';

const SVG = 'http://www.w3.org/2000/svg';
const HOME_WAIT = 12000;
const MOST_HOPS = 8;

const make = (tag, className, text) => {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (text !== undefined) el.textContent = text;
  return el;
};

const cheeseIcon = (sprite, className) => {
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('viewBox', '0 0 48 48');
  svg.setAttribute('class', className);
  const use = document.createElementNS(SVG, 'use');
  use.setAttribute('href', `${sprite}#ostskive`);
  svg.append(use);
  return svg;
};

export function setupCheeseChip({ chip, item, number, sprite, calm, changed }) {
  const icon = item.querySelector('svg');
  let shown = cheeseBank();
  let frozen = false;
  let awaiting = false;
  let counting = 0;
  let waiting = 0;
  const timers = new Set();
  const hops = new Set();

  const pop = () => {
    if (calm.matches) return;
    item.classList.remove('tik');
    void item.offsetWidth;
    item.classList.add('tik');
  };

  const paint = () => {
    number.textContent = String(shown);
    const digits = String(shown).length;
    if (digits > 1) chip.dataset.cifre = String(digits);
    else delete chip.dataset.cifre;
  };

  const render = () => {
    paint();
    changed();
  };

  const show = value => {
    const moved = value !== shown;
    shown = value;
    render();
    if (moved) pop();
  };

  const countTo = target => {
    clearInterval(counting);
    if (calm.matches || Math.abs(target - shown) < 2) return show(target);
    const step = Math.max(1, Math.ceil(Math.abs(target - shown) / 12));
    counting = setInterval(() => {
      const next = shown + Math.sign(target - shown) * step;
      const done = Math.sign(target - next) !== Math.sign(target - shown);
      show(done ? target : next);
      if (done) clearInterval(counting);
    }, 55);
  };

  const settle = () => {
    if (frozen || awaiting) return render();
    countTo(cheeseBank());
  };

  const later = (action, wait) => {
    const timer = setTimeout(() => {
      timers.delete(timer);
      action();
    }, wait);
    timers.add(timer);
  };

  const hop = (won, x, y) => {
    const owed = Math.max(0, Math.floor(won));
    if (!owed) return settle();
    clearInterval(counting);
    shown = Math.max(0, cheeseBank() - owed);
    render();
    if (calm.matches || !Number.isFinite(x) || !Number.isFinite(y)) return countTo(cheeseBank());
    const flying = Math.min(MOST_HOPS, owed);
    const share = Math.floor(owed / flying);
    for (let index = 0; index < flying; index++)
      later(() => {
        const mark = cheeseIcon(sprite, 'by-hop');
        document.body.append(mark);
        const aim = icon.getBoundingClientRect();
        const toX = aim.left + aim.width / 2 - 14;
        const toY = aim.top + aim.height / 2 - 14;
        const rise = Math.max(70, Math.abs(toY - y) * 0.35);
        const move = mark.animate(
          [
            { transform: `translate(${x - 14}px, ${y - 14}px) scale(0.6)`, opacity: 0 },
            {
              transform: `translate(${(x + toX) / 2 - 14}px, ${Math.min(y, toY) - rise}px) scale(1.15) rotate(180deg)`,
              opacity: 1,
              offset: 0.45,
            },
            { transform: `translate(${toX}px, ${toY}px) scale(0.75) rotate(360deg)`, opacity: 1 },
          ],
          { duration: 680, easing: 'cubic-bezier(.4,0,.3,1)' },
        );
        hops.add(mark);
        move.onfinish = () => {
          hops.delete(mark);
          mark.remove();
          const last = index === flying - 1;
          show(last ? cheeseBank() : Math.min(cheeseBank(), shown + share));
        };
      }, index * 130);
  };

  const onChange = () => settle();
  const onStart = () => {
    frozen = true;
    clearInterval(counting);
  };
  const onLeave = event => {
    frozen = false;
    if (event.detail?.id === 'flugt') {
      awaiting = true;
      clearTimeout(waiting);
      waiting = setTimeout(() => {
        awaiting = false;
        settle();
      }, HOME_WAIT);
    } else settle();
  };
  const onHome = event => {
    awaiting = false;
    frozen = false;
    clearTimeout(waiting);
    const { won, x, y } = event.detail || {};
    hop(won, x, y);
  };
  document.addEventListener('ost:skift', onChange);
  document.addEventListener('spil:start', onStart);
  document.addEventListener('spil:forlad', onLeave);
  document.addEventListener('ost:hjem', onHome);
  paint();

  return {
    shown: () => shown,
    dispose() {
      clearInterval(counting);
      clearTimeout(waiting);
      timers.forEach(clearTimeout);
      hops.forEach(mark => mark.remove());
      document.removeEventListener('ost:skift', onChange);
      document.removeEventListener('spil:start', onStart);
      document.removeEventListener('spil:forlad', onLeave);
      document.removeEventListener('ost:hjem', onHome);
    },
  };
}
