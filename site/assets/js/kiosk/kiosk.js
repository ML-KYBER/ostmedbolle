import { cheeseBank } from '../cheese/bank.js';
import { cheeses } from '../cheese/words.js';
import { reducedMotion } from '../front/config.js';
import { query } from '../front/dom.js';
import { make } from '../core/elements.js';
import { leaveCard } from '../doors/dive.js';
import { track } from '../privacy/consent.js';
import { createBankLine } from './bank-line.js';
import { createFigure, dressStreet } from './figure.js';
import {
  HATS,
  buyHat,
  earnedHats,
  goalLine,
  hatById,
  nextHat,
  ownedHats,
  wearHat,
  wornHat,
} from './hats.js';
import { createShelves } from './shelves.js';

const CLOSE_MS = 320;
const STEALABLE = 'krone';

const owned = () => [...ownedHats(), ...earnedHats()];

const makeStealButton = action => {
  const row = make('div', 'kiosk-raekke');
  const steal = make('button', 'btn kiosk-stjael', 'Stjæl');
  steal.type = 'button';
  steal.hidden = true;
  action.replaceWith(row);
  row.append(action, steal);
  return { row, steal };
};

const paintAction = (action, { picked, worn, have, bank }) => {
  const { price } = hatById(picked);
  action.disabled = false;
  action.classList.remove('kan-ikke');
  if (worn === picked) action.textContent = 'Tag af';
  else if (have.includes(picked)) action.textContent = 'Tag på';
  else if (bank >= price) action.textContent = `Køb for ${price} oste`;
  else {
    action.textContent = `Du mangler ${cheeses(price - bank)}`;
    action.disabled = true;
    action.classList.add('kan-ikke');
  }
};

const paintWay = (way, bank, canSteal) => {
  const next = nextHat();
  way.replaceChildren(make('span', '', goalLine(bank)));
  if (next?.price > bank)
    way.append(make('span', 'kiosk-stille', 'Ost finder du på gaden og i Bolleflugten.'));
  if (canSteal) way.lastChild.textContent = 'Bliver du snuppet, koster det al din ost.';
};

export function setupKiosk() {
  const card = query('#kiosk');
  const opener = query('.h-kiosk');
  if (!card || !opener) return;
  const action = card.querySelector('.kiosk-knap');
  const said = card.querySelector('.kiosk-sagt');
  const { row, steal } = makeStealButton(action);
  const figure = createFigure(card.querySelector('.kiosk-figur'));
  const shelves = createShelves(card.querySelector('.kiosk-hylde'), id => {
    picked = id;
    render();
  });
  const bankLine = createBankLine(card.querySelector('.kiosk-ost'));
  let picked = HATS[0].id;
  let keyboardUse = false;
  let closeTimer = 0;

  const render = () => {
    shelves.stockSea();
    const look = { picked, have: owned(), worn: wornHat(), bank: cheeseBank() };
    const { have, worn, bank } = look;
    bankLine.refresh(bank);
    shelves.paint(look);
    figure.tryOn(picked);
    const hadFocus = document.activeElement === action;
    paintAction(action, look);
    if (hadFocus && action.disabled) shelves.focus(picked);
    const canSteal =
      picked === STEALABLE &&
      !have.includes(picked) &&
      worn !== picked &&
      bank < hatById(picked).price;
    steal.hidden = !canSteal;
    row.classList.toggle('to', canSteal);
    paintWay(card.querySelector('.kiosk-vej'), bank, canSteal);
  };

  const open = byKeyboard => {
    clearTimeout(closeTimer);
    keyboardUse = byKeyboard;
    picked = wornHat() || nextHat()?.id || HATS[0].id;
    bankLine.reset();
    render();
    said.textContent = '';
    card.classList.remove('ud');
    card.hidden = false;
    opener.setAttribute('aria-expanded', 'true');
    query('#kiosk-h').focus({ preventScroll: true });
    track('kiosk');
    document.dispatchEvent(new CustomEvent('kiosk:open'));
  };

  const close = (instant, film = true) => {
    if (card.hidden || card.classList.contains('ud')) return;
    opener.setAttribute('aria-expanded', 'false');
    if (card.contains(document.activeElement) && !instant) {
      if (keyboardUse) opener.focus({ preventScroll: true });
      else document.activeElement.blur();
    }
    const finish = () => {
      card.hidden = true;
      card.classList.remove('ud');
      document.dispatchEvent(new CustomEvent('kiosk:closed'));
    };
    if (reducedMotion || instant) return finish();
    if (film && leaveCard(opener, finish)) return;
    card.classList.add('ud');
    closeTimer = setTimeout(finish, CLOSE_MS);
  };

  const press = () => {
    const hat = hatById(picked);
    if (!hat) return;
    const have = owned().includes(picked);
    if (wornHat() === picked) return void wearHat(null);
    if (have) return void wearHat(picked);
    const from = cheeseBank();
    bankLine.hold();
    const bought = buyHat(picked);
    if (!bought) {
      bankLine.letGo();
      return render();
    }
    said.textContent = '';
    requestAnimationFrame(() => (said.textContent = `${hat.name} er din.`));
    bankLine.settle(true, from);
    if (!reducedMotion) figure.land();
  };

  const takeCrown = () => {
    if (steal.hidden || card.hidden || card.classList.contains('ud')) return;
    keyboardUse = false;
    close(false, false);
    document.dispatchEvent(new CustomEvent('kiosk:theft'));
  };

  opener.addEventListener('click', event => {
    if (!card.hidden) return;
    open(!event.detail);
  });
  card.querySelector('.shut').addEventListener('click', () => close(false));
  action.addEventListener('click', press);
  steal.addEventListener('click', takeCrown);
  card.addEventListener('pointerdown', event => event.stopPropagation());
  card.addEventListener('click', event => {
    if (event.target !== card) return;
    event.stopPropagation();
    close(false);
  });
  card.addEventListener('keydown', event => {
    event.stopPropagation();
    if (event.key === 'Escape') close(false);
  });
  addEventListener(
    'keydown',
    event => {
      if (event.key === 'Tab' && !card.hidden) keyboardUse = true;
    },
    true,
  );
  document.addEventListener('cheese:change', event => {
    if (card.hidden) return;
    if (event.detail?.source !== 'hat') bankLine.settle(false);
    render();
  });
  document.addEventListener('hat:change', () => {
    dressStreet();
    if (!card.hidden) render();
  });
  dressStreet();
}
