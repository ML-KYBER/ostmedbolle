import { make } from '../core/elements.js';
import { wait } from '../core/timing.js';
import { counterIsHeard } from './counter.js';
import { reduced } from './figures.js';
import { playGate, standByGate } from './gate.js';
import { enterTown, playReveal } from './reveal.js';
import { askAtCastle } from './herald.js';

const BUN_COUNT = 6;
const SWIPE_PX = 24;
const GLIDE_MS = 1300;

const root = document.documentElement;

let screen = null;
let button = null;
let bunLayer = null;

function splitLetters(strong) {
  const word = strong.textContent.trim();
  strong.textContent = '';
  const spoken = make('span', 'velkomst-sr', word);
  const shown = make('span');
  shown.setAttribute('aria-hidden', 'true');
  [...word].forEach((letter, index) => {
    const part = make('span', 'velk-b', letter);
    part.style.setProperty('--i', String(index));
    shown.append(part);
  });
  strong.append(spoken, shown);
}

function createBun(index) {
  const bun = make('img');
  bun.src = `assets/bun-${(index % 6) + 1}.svg`;
  bun.alt = '';
  bun.draggable = false;
  const seed = (index * 37 + 11) % 100;
  const narrow = innerWidth < 768;
  const left = narrow ? -3 + (seed % 6) : 3 + (seed % 14);
  const right = narrow ? 92 + (seed % 5) : 82 + (seed % 12);
  const side = index % 2 ? -1 : 1;
  for (const [name, value] of Object.entries({
    '--x': `${index % 2 ? left : right}%`,
    '--y': `${8 + ((index * 23 + seed / 3) % 70)}%`,
    '--s': `${34 + (seed % 5) * 9}px`,
    '--t': `${7 + (seed % 6)}s`,
    '--dx': `${side * (30 + seed / 2)}px`,
    '--dy': `${40 + seed / 2}px`,
    '--dr': `${side * (20 + seed / 3)}deg`,
  }))
    bun.style.setProperty(name, value);
  return bun;
}

function addBuns() {
  const sky = document.querySelector('.gade-himmel');
  if (!sky) return;
  bunLayer = make('div', 'velk-boller');
  bunLayer.setAttribute('aria-hidden', 'true');
  for (let index = 0; index < BUN_COUNT; index++) bunLayer.append(createBun(index));
  sky.append(bunLayer);
}

function build() {
  screen = document.querySelector('#velkomst');
  button = screen.querySelector('.velkomst-vink');
  const word = screen.querySelector('.velkomst-hej strong');
  splitLetters(word);
  word.classList.add('delt');
  addBuns();
}

function startSignal() {
  return new Promise(resolve => {
    let touchStart = null;
    let started = false;
    const stop = () => {
      removeEventListener('wheel', onWheel, true);
      removeEventListener('keydown', onKey, true);
      removeEventListener('touchstart', onTouchStart, true);
      removeEventListener('touchmove', onTouchMove, true);
      button.removeEventListener('click', go);
    };
    const go = () => {
      if (started) return;
      started = true;
      stop();
      resolve();
    };
    const onWheel = event => {
      event.preventDefault();
      event.stopPropagation();
      if (Math.abs(event.deltaY) + Math.abs(event.deltaX) > 4) go();
    };
    const onKey = event => {
      if (event.altKey || event.ctrlKey || event.metaKey) return;
      const key = event.key;
      const onButton = document.activeElement === button;
      const free = document.activeElement === document.body || onButton;
      if (!free) return;
      if (['Enter', ' ', 'ArrowRight', 'ArrowDown', 'PageDown'].includes(key)) {
        event.preventDefault();
        event.stopPropagation();
        go();
      }
    };
    const onTouchStart = event => {
      const touch = event.touches[0];
      touchStart = touch ? { x: touch.clientX, y: touch.clientY } : null;
    };
    const onTouchMove = event => {
      const touch = event.touches[0];
      if (!touchStart || !touch || event.target.closest?.('footer')) return;
      if (Math.hypot(touch.clientX - touchStart.x, touch.clientY - touchStart.y) > SWIPE_PX) go();
    };
    addEventListener('wheel', onWheel, { capture: true, passive: false });
    addEventListener('keydown', onKey, true);
    addEventListener('touchstart', onTouchStart, { capture: true, passive: true });
    addEventListener('touchmove', onTouchMove, { capture: true, passive: true });
    button.addEventListener('click', go);
  });
}

function finish() {
  enterTown();
  bunLayer?.remove();
  screen?.remove();
  document.querySelectorAll('.velk-scene, .velk-plads, .velk-skyer').forEach(node => node.remove());
}

export async function runWelcome() {
  try {
    build();
    await startSignal();
    root.classList.add('velk-port');
    screen.classList.add('farvel');
    setTimeout(() => screen?.classList.add('weg'), reduced() ? 0 : 750);
    if (!reduced()) await wait(GLIDE_MS);
    const gate = await playGate();
    if (gate) await playReveal(gate.proceed());
    standByGate();
  } finally {
    finish();
  }
  await counterIsHeard();
  await askAtCastle().catch(() => null);
}
