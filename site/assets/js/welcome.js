import { playGate, standByGate } from './town-gate.js';
import { playReveal } from './town-reveal.js';
import { askAtCastle } from './herald.js';

const ENTERED = 'bmo-by';
const BUN_COUNT = 6;
const SWIPE_PX = 24;
const GLIDE_MS = 1300;

const root = document.documentElement;
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

let screen = null;
let button = null;
let bunLayer = null;

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

function splitLetters(strong) {
  const word = strong.textContent.trim();
  strong.textContent = '';
  const spoken = el('span', 'velkomst-sr', word);
  const shown = el('span');
  shown.setAttribute('aria-hidden', 'true');
  [...word].forEach((letter, index) => {
    const part = el('span', 'velk-b', letter);
    part.style.setProperty('--i', String(index));
    shown.append(part);
  });
  strong.append(spoken, shown);
}

function addBuns() {
  const sky = document.querySelector('.gade-himmel');
  if (!sky) return;
  bunLayer = el('div', 'velk-boller');
  bunLayer.setAttribute('aria-hidden', 'true');
  for (let index = 0; index < BUN_COUNT; index++) {
    const bun = el('img');
    bun.src = `assets/bun-${(index % 6) + 1}.svg`;
    bun.alt = '';
    bun.draggable = false;
    const seed = (index * 37 + 11) % 100;
    const narrow = innerWidth < 768;
    const left = narrow ? -3 + (seed % 6) : 3 + (seed % 14);
    const right = narrow ? 92 + (seed % 5) : 82 + (seed % 12);
    bun.style.setProperty('--x', `${index % 2 ? left : right}%`);
    bun.style.setProperty('--y', `${8 + ((index * 23 + seed / 3) % 70)}%`);
    bun.style.setProperty('--s', `${34 + (seed % 5) * 9}px`);
    bun.style.setProperty('--t', `${7 + (seed % 6)}s`);
    bun.style.setProperty('--dx', `${(index % 2 ? -1 : 1) * (30 + seed / 2)}px`);
    bun.style.setProperty('--dy', `${40 + seed / 2}px`);
    bun.style.setProperty('--dr', `${(index % 2 ? -1 : 1) * (20 + seed / 3)}deg`);
    bunLayer.append(bun);
  }
  sky.append(bunLayer);
}

function build() {
  screen = document.querySelector('#velkomst');
  if (!screen) {
    screen = el('div', 'velkomst');
    screen.id = 'velkomst';
    const hej = el('p', 'velkomst-hej');
    hej.append(el('span', '', 'Velkommen til'), ' ', el('strong', '', 'Bollebyen'));
    const vink = el('p', 'velkomst-vink');
    vink.append(
      el('span', 'vink-mus', 'Scroll for at gå ind'),
      el('span', 'vink-finger', 'Swipe for at gå ind'),
    );
    screen.append(hej, el('button', 'velkomst-knap', 'Gå ind i byen'), vink);
    document.querySelector('main').after(screen);
  }
  button = screen.querySelector('.velkomst-knap');
  button.type = 'button';
  const hej = screen.querySelector('.velkomst-hej');
  splitLetters(hej.querySelector('strong'));
  if (!screen.querySelector('.velkomst-linje'))
    hej.after(el('p', 'velkomst-linje', 'Find den bedste bolle med ost'));
  hej.querySelector('strong').classList.add('delt');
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
      if (!touchStart || !touch || event.target.closest?.('footer, button')) return;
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
  try {
    localStorage.setItem(ENTERED, '1');
  } catch {}
  root.classList.remove('velkomst', 'velk-port', 'velk-rejs');
  bunLayer?.remove();
  screen?.remove();
  document
    .querySelectorAll('.velk-scene, .velk-plads, .velk-skyer, .velk-stoev')
    .forEach(node => node.remove());
}

export async function runWelcome() {
  try {
    build();
    button.focus({ preventScroll: true });
    await startSignal();
    root.classList.add('velk-port');
    screen.classList.add('farvel');
    setTimeout(() => screen?.classList.add('weg'), reduced() ? 0 : 750);
    if (!reduced()) await sleep(GLIDE_MS);
    await playGate();
    await playReveal();
    standByGate();
  } finally {
    finish();
  }
  await askAtCastle().catch(() => null);
}
