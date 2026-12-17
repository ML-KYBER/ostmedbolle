import { steder } from '../kort/js/place-data.js';
import { setupConsent } from '../assets/js/consent.js';
import { setupSiteMenu } from '../assets/js/site-menu.js?v=2';
import {
  DOOR_COUNT,
  SCRAMBLED,
  bestPlaces,
  copenhagenToday,
  openDoors,
  scoreText,
  visitDate,
  waitText,
} from './doors.js';

setupConsent();
setupSiteMenu();

const calendar = document.getElementById('kalender');
const message = document.getElementById('besked');
const snow = document.getElementById('sne');
const todayButton = document.getElementById('dagens');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const wideColumns = matchMedia('(min-width: 46rem)');

const doors = new Map(bestPlaces(steder).map(entry => [entry.door, entry.place]));
const unlocked = openDoors(copenhagenToday());
const tiles = new Map();
let current = null;
let card = null;

const element = (tag, className, text) => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  return node;
};

const link = (text, href, external) => {
  const anchor = element('a', 'kort-link', text);
  anchor.href = href;
  if (external) {
    anchor.target = '_blank';
    anchor.rel = 'noopener';
  }
  return anchor;
};

const buildTile = door => {
  const place = doors.get(door);
  const item = element('li', `dor-felt farve-${(door * 3 + (door >> 2)) % 4} haeld-${door % 5}`);
  const button = element('button', 'dor');
  button.type = 'button';
  button.dataset.dor = String(door);
  const behind = element('img', 'dor-bag');
  behind.src = `../assets/bun-${(door % 6) + 1}.svg`;
  behind.alt = '';
  button.append(behind);
  button.append(element('span', 'dor-tal', String(door)));
  if (door > unlocked) {
    button.setAttribute('aria-disabled', 'true');
    button.setAttribute('aria-label', `Låge ${door}, låst`);
  } else {
    button.setAttribute('aria-label', `Låge ${door}: ${place.navn}`);
    button.setAttribute('aria-expanded', 'false');
  }
  if (door === DOOR_COUNT) item.classList.add('guld');
  item.append(button);
  return item;
};

const buildCard = (door, place) => {
  const visit = place.besog[0];
  const box = element('li', 'kortfelt');
  const inner = element('article', 'kort');
  inner.setAttribute('aria-label', `Låge ${door}`);
  inner.tabIndex = -1;
  box.id = `kort-${door}`;
  inner.append(element('p', 'kort-dag', `Låge ${door}`));
  inner.append(element('h2', 'kort-navn', place.navn));
  inner.append(element('p', 'kort-by', place.by));
  const facts = element('ul', 'kort-fakta');
  facts.append(element('li', 'fakta-score', `BMO-score ${scoreText(visit.bmo)}`));
  if (visit.pris != null) facts.append(element('li', 'fakta-pris', `${visit.pris} kr.`));
  if (visit.ostetype) facts.append(element('li', 'fakta-ost', visit.ostetype));
  inner.append(facts);
  inner.append(element('p', 'kort-dato', `Besøgt ${visitDate(visit.dato)}`));
  const links = element('p', 'kort-links');
  links.append(link('Se på kortet', `/kort/#${place.slug}`, false));
  if (visit.link) links.append(link('Anmeldelsen', visit.link, true));
  inner.append(links);
  const close = element('button', 'kort-luk', 'Luk');
  close.type = 'button';
  close.addEventListener('click', () => closeDoor(true));
  inner.append(close);
  box.append(inner);
  return box;
};

const columns = () => (wideColumns.matches ? 6 : 3);

const placeCard = () => {
  if (!card || current == null) return;
  const index = [...calendar.querySelectorAll('.dor-felt')].indexOf(tiles.get(current).item);
  const rowEnd = Math.min((Math.floor(index / columns()) + 1) * columns() - 1, DOOR_COUNT - 1);
  const anchor = calendar.querySelectorAll('.dor-felt')[rowEnd];
  if (card.previousElementSibling !== anchor) anchor.after(card);
};

function closeDoor(focusDoor) {
  if (current == null) return;
  const { button, item } = tiles.get(current);
  item.classList.remove('aaben');
  button.setAttribute('aria-expanded', 'false');
  button.removeAttribute('aria-controls');
  card?.remove();
  card = null;
  const was = current;
  current = null;
  if (focusDoor) tiles.get(was).button.focus();
}

const openDoor = (door, moveFocus = true) => {
  if (current === door) return closeDoor(false);
  closeDoor(false);
  const { button, item } = tiles.get(door);
  current = door;
  item.classList.add('aaben');
  button.setAttribute('aria-expanded', 'true');
  card = buildCard(door, doors.get(door));
  button.setAttribute('aria-controls', card.id);
  placeCard();
  message.textContent = '';
  if (moveFocus) card.firstElementChild.focus();
};

let keyboardUse = false;

document.addEventListener('pointerdown', () => (keyboardUse = false), true);

document.addEventListener('keydown', event => {
  if (event.key === 'Tab' || event.key === 'Enter' || event.key === ' ') keyboardUse = true;
  if (event.key === 'Escape' && current != null) closeDoor(keyboardUse);
});

const wobble = (door, item) => {
  message.textContent = waitText(door);
  item.classList.remove('ryst');
  item.getBoundingClientRect();
  item.classList.add('ryst');
};

for (const door of SCRAMBLED) {
  const item = buildTile(door);
  const button = item.firstElementChild;
  tiles.set(door, { item, button });
  button.addEventListener('click', () => (door > unlocked ? wobble(door, item) : openDoor(door)));
  item.addEventListener('animationend', () => item.classList.remove('ryst'));
  calendar.append(item);
}

wideColumns.addEventListener('change', placeCard);

todayButton.addEventListener('click', () => {
  if (unlocked === 0) {
    message.textContent = 'Kalenderen åbner den 1. december';
    return;
  }
  const door = unlocked;
  const { item } = tiles.get(door);
  item.scrollIntoView({ behavior: reduced.matches ? 'auto' : 'smooth', block: 'center' });
  if (current !== door) openDoor(door);
});

if (!reduced.matches) {
  for (let i = 0; i < 14; i++) {
    const flake = document.createElement('img');
    flake.className = `flage flage-${i}`;
    flake.src = `../assets/bun-${(i % 6) + 1}.svg`;
    flake.alt = '';
    flake.width = 40;
    flake.height = 28;
    snow.append(flake);
  }
}
