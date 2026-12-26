import { whenStill } from '../town/still.js';
import { todaysDay } from './calendar-days.js';
import { box, iconsFrom } from './calendar-draw.js';
import { dresses } from './calendar-dress.js';
import { measureStreet } from './calendar-measures.js';

const SETTLE = 120;
const DRIFT = 0.28;

const findParts = section => {
  const strip = section.querySelector('.gade-strip');
  const list = section.querySelector('.univers-kort');
  const skyline = section.querySelector('.gade-skyline');
  const art = section.querySelector('use[href*="gade.svg"]')?.getAttribute('href').split('#')[0];
  return strip && list && skyline && art ? { strip, list, skyline, art } : null;
};

export function dressStreet({ now = new Date(), search = location.search } = {}) {
  const section = document.querySelector('section.gade');
  const day = todaysDay(now, search);
  if (!section || !day || section.dataset.kalender) return null;
  const parts = findParts(section);
  if (!parts) return null;
  const { strip, list, skyline, art } = parts;
  section.dataset.kalender = day;
  section.classList.add(`dag-${day}`);

  const sky = document.createElement('div');
  sky.className = 'kal-himmel';
  sky.setAttribute('aria-hidden', 'true');
  skyline.after(sky);
  const street = box('kal-gade', strip);
  const board = { street, sky, art, icon: iconsFrom(art) };
  const build = () => {
    street.replaceChildren();
    dresses[day](board, measureStreet(section, strip, list));
  };
  build();

  const bonfire = sky.querySelector('.kal-baal');
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  section.addEventListener('street:step', event => {
    if (bonfire && !still.matches)
      bonfire.style.translate = `${(-event.detail.at * DRIFT).toFixed(1)}px 0`;
  });
  let timer = 0;
  new ResizeObserver(() => {
    clearTimeout(timer);
    timer = setTimeout(whenStill(build), SETTLE);
  }).observe(section);
  const rest = () => section.classList.toggle('kal-stille', document.hidden);
  document.addEventListener('visibilitychange', rest);
  rest();
  return { day };
}
