import { wait } from '../core/timing.js';
import { reduced } from './figures.js';

const root = document.documentElement;

export const liftWalker = (walker, from, to, duration) =>
  walker.animate([{ transform: `translateY(${-from}px)` }, { transform: `translateY(${-to}px)` }], {
    duration: reduced() ? 0 : duration,
    easing: 'cubic-bezier(0.5, 0, 0.2, 1)',
    fill: 'forwards',
  });

async function findDialogue() {
  let box = null;
  for (let tries = 0; tries < 40 && !box; tries++) {
    box = document.querySelector('.dialogue');
    if (!box) await wait(50);
  }
  return box;
}

const measureRoom = (box, { cast, crest, ground, lift }) => {
  const rects = cast.map(node => node.getBoundingClientRect());
  const text = box.querySelector('.dialogue-krop');
  const capped = box.offsetHeight;
  return {
    heads: Math.min(...rects.map(rect => rect.top)) + lift - 10,
    side: Math.max(...rects.map(rect => rect.right)) + 24,
    ceiling: Math.max(0, ...crest.map(node => node.getBoundingClientRect().bottom)) + 10,
    high: (crest[0]?.getBoundingClientRect().top ?? 10) + 20,
    capped,
    height: capped + (text ? Math.max(0, text.scrollHeight - text.clientHeight) : 0),
    width: box.offsetWidth,
    feet: innerHeight - ground + 4,
  };
};

const placeBox = ({ heads, side, ceiling, high, capped, height, width, feet }) => {
  if (heads - height >= ceiling) return { edge: heads, beside: false, grow: true };
  if (side + width <= innerWidth - 12 && ceiling + height <= feet - 12)
    return { edge: ceiling + height, beside: true, grow: true };
  if (heads - height >= high) return { edge: high + height, beside: false, grow: true };
  if (heads - capped >= high) return { edge: high + capped, beside: false, grow: false };
  return { edge: 0, beside: false, grow: true };
};

const moveBox = (box, { edge, beside, grow }, side) => {
  box.style.maxHeight = edge && grow ? 'none' : '';
  box.style.bottom = edge ? `${Math.round(innerHeight - edge)}px` : '';
  box.style.left = beside ? `${Math.round(side)}px` : '';
  box.style.right = beside ? 'auto' : '';
};

export async function makeRoomForDialogue(section, walker) {
  const box = await findDialogue();
  const stage = { lift: 0 };
  if (!box) return stage;
  const ground = parseFloat(getComputedStyle(section.querySelector('.gade-jord')).height) || 100;
  const bottom = parseFloat(getComputedStyle(box).bottom) || 12;
  const cast = [walker, ...section.querySelectorAll('.vp-taeller, .vp-bom')];
  const crest = [...document.querySelectorAll('main > .logo, main > .logo .fan')];
  let first = true;
  const fit = () => {
    if (!box.isConnected || box.classList.contains('ud')) return;
    const room = measureRoom(box, { cast, crest, ground, lift: stage.lift });
    const { capped, height, ceiling, feet, side } = room;
    const place = placeBox(room);
    const { edge, grow } = place;
    moveBox(box, place, side);
    root.classList.toggle('velk-hoej', edge > 0 && edge - (grow ? height : capped) < ceiling - 1);
    const top = innerHeight - bottom - capped;
    const lift = edge ? 0 : Math.max(0, Math.round(feet - (top - 8)));
    if (lift === stage.lift && !first) return;
    section.style.setProperty('--velk-lift', `${lift}px`);
    liftWalker(walker, stage.lift, lift, first ? 800 : 300);
    stage.lift = lift;
    first = false;
  };
  fit();
  const refit = event => event.detail?.element === box && fit();
  const release = event => {
    if (event.detail?.element !== box) return;
    root.classList.remove('velk-hoej');
    document.removeEventListener('dialogue:resize', refit);
    document.removeEventListener('dialogue:close', release);
  };
  document.addEventListener('dialogue:resize', refit);
  document.addEventListener('dialogue:close', release);
  return stage;
}
