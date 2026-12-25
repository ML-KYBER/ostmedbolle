import { currentStop } from './street.js';
import { ownedHats, wornHat } from '../kiosk/hats.js';
import { whenStill } from '../town/still.js';

const WAIT_MS = 900;
const STAY_MS = 4200;
const EDGE = 4;
const WIDE = 150;
const SIDE = { x: 0.94, y: 0.29 };
const HELLO = 'Goddag. Alt er håndsyet. Og spiseligt.';
const PROVERB = 'Kronen? Der er forskel på kong Salomon og Jørgen Hattemager.';
const PROVERB_SHORT = 'Kronen? Der er forskel på kong Salomon og en hattemager.';
const CROWNED = 'Deres Majestæt.';

const tie = text => text.replace(/ (\S+)$/, '\u00a0$1');

const lineFor = room => {
  const owned = ownedHats();
  if (wornHat() === 'krone') return CROWNED;
  if (!owned.length || owned.includes('krone')) return HELLO;
  return room < WIDE ? PROVERB_SHORT : PROVERB;
};

export function setupHatter({ section, layer, busy }) {
  const house = section.querySelector('.h-kiosk');
  const shop = document.querySelector('#kiosk');
  if (!house || !shop) return { dispose() {} };
  const index = [...section.querySelectorAll('.univers-kort .uk')].indexOf(house);
  const said = new Set();
  const bubble = document.createElement('span');
  bubble.className = 'hattemager-boble';
  layer.append(bubble);
  let timer = 0;

  const place = () => {
    const view = section.getBoundingClientRect();
    const box = house.getBoundingClientRect();
    const x = box.left + box.width * SIDE.x - view.left;
    bubble.style.left = `${x.toFixed(1)}px`;
    bubble.style.bottom = `${(view.bottom - box.bottom + box.height * SIDE.y).toFixed(1)}px`;
    const room = Math.floor(view.width - x - EDGE);
    bubble.style.setProperty('--plads', `${room}px`);
    return room;
  };
  const fit = () => {
    bubble.style.width = '';
    const range = document.createRange();
    range.selectNodeContents(bubble);
    const lines = range.getBoundingClientRect();
    const air = lines.left - bubble.getBoundingClientRect().left;
    bubble.style.width = `${Math.ceil(lines.width + 2 * air) + 1}px`;
  };
  const hide = () => bubble.classList.remove('vist');
  const speak = () => {
    if (currentStop() !== index || busy() || !shop.hidden) return;
    if (document.documentElement.classList.contains('jagt')) return;
    const text = lineFor(place());
    if (said.has(text)) return;
    said.add(text);
    bubble.textContent = tie(text);
    fit();
    bubble.classList.add('vist');
    timer = setTimeout(hide, STAY_MS);
  };
  const later = () => {
    clearTimeout(timer);
    timer = setTimeout(speak, WAIT_MS);
  };
  const onStep = event => {
    if (event.detail.index === index) {
      if (bubble.classList.contains('vist')) {
        place();
        fit();
      } else later();
      return;
    }
    clearTimeout(timer);
    hide();
  };
  const onShut = whenStill(() => wornHat() === 'krone' && later());
  const onOpen = () => {
    clearTimeout(timer);
    hide();
  };
  section.addEventListener('gade:skridt', onStep);
  document.addEventListener('kiosk:aaben', onOpen);
  document.addEventListener('kiosk:lukket', onShut);

  return {
    dispose() {
      clearTimeout(timer);
      section.removeEventListener('gade:skridt', onStep);
      document.removeEventListener('kiosk:aaben', onOpen);
      document.removeEventListener('kiosk:lukket', onShut);
      bubble.remove();
    },
  };
}
