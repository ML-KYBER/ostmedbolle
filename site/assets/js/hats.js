import { storage } from './utils.js';
import { cheeseBank, spendCheese } from './cheese-bank.js';

export const HATS = [
  { id: 'fest', name: 'Festhat', price: 10 },
  { id: 'bager', name: 'Bagerhue', price: 40 },
  { id: 'nisse', name: 'Nissehue', price: 80 },
  { id: 'viking', name: 'Vikingehjelm', price: 150 },
  { id: 'ost', name: 'Ostehat', price: 300 },
  { id: 'krone', name: 'Krone', price: 500 },
];

const OWNED = 'bmo-hatte';
const WORN = 'bmo-hat';

let borrowed = null;

const known = id => HATS.some(hat => hat.id === id);

const readOwned = () => {
  let list;
  try {
    list = JSON.parse(storage.get(OWNED));
  } catch (error) {
    return [];
  }
  if (!Array.isArray(list)) return [];
  if (!list.every(known)) return [];
  return HATS.map(hat => hat.id).filter(id => list.includes(id));
};

export const hatById = id => HATS.find(hat => hat.id === id) || null;

export const ownedHats = () => readOwned();

export const nextHat = () => {
  const owned = readOwned();
  return HATS.find(hat => !owned.includes(hat.id)) || null;
};

export const cheeses = count => `${count} ${count === 1 ? 'ost' : 'oste'}`;

export const goalLine = bank => {
  const hat = nextHat();
  if (!hat) return 'Du har alle seks hatte.';
  const missing = hat.price - bank;
  return missing > 0
    ? `Næste hat: ${hat.name}. Du mangler ${cheeses(missing)}.`
    : `Næste hat: ${hat.name}. Du har ost nok.`;
};

export function wornHat() {
  if (borrowed) return borrowed;
  const id = storage.get(WORN);
  return known(id) && readOwned().includes(id) ? id : null;
}

const announce = () =>
  document.dispatchEvent(
    new CustomEvent('hat:skift', { detail: { worn: wornHat(), owned: readOwned() } }),
  );

export function borrowHat(id) {
  borrowed = known(id) ? id : null;
  announce();
}

const write = (key, value) => {
  storage.set(key, value);
  return storage.get(key) === value;
};

const restore = (key, was) => {
  if (was === null) {
    try {
      localStorage.removeItem(key);
    } catch (error) {}
  } else storage.set(key, was);
};

export function wearHat(id) {
  if (id === null) {
    const was = storage.get(WORN);
    try {
      localStorage.removeItem(WORN);
    } catch (error) {}
    if (storage.get(WORN) !== null) {
      restore(WORN, was);
      return false;
    }
    announce();
    return true;
  }
  if (!known(id) || !readOwned().includes(id)) return false;
  if (!write(WORN, id)) return false;
  announce();
  return true;
}

export function buyHat(id) {
  const hat = hatById(id);
  if (!hat) return false;
  const owned = readOwned();
  if (owned.includes(id) || cheeseBank() < hat.price) return false;
  const oldList = storage.get(OWNED);
  const oldWorn = storage.get(WORN);
  const next = HATS.map(item => item.id).filter(item => item === id || owned.includes(item));
  if (!write(OWNED, JSON.stringify(next))) return false;
  const before = cheeseBank();
  const paid = spendCheese(hat.price, 'hat') && cheeseBank() !== before;
  if (!paid) {
    restore(OWNED, oldList);
    announce();
    return false;
  }
  if (!write(WORN, id)) restore(WORN, oldWorn);
  announce();
  return true;
}

addEventListener('storage', event => {
  if (event.key === null || event.key === OWNED || event.key === WORN) announce();
});
