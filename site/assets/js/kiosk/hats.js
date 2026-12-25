import { storage } from '../core/utils.js';
import { cheeseBank, spendCheese } from '../cheese/bank.js';

export const HATS = [
  { id: 'fest', name: 'Festhat', price: 10 },
  { id: 'bager', name: 'Bagerhue', price: 40 },
  { id: 'nisse', name: 'Nissehue', price: 80 },
  { id: 'viking', name: 'Vikingehjelm', price: 150 },
  { id: 'ost', name: 'Ostehat', price: 300 },
  { id: 'krone', name: 'Krone', price: 500 },
];

export const SEA_HATS = [
  { id: 'sydvest', name: 'Sydvest', from: 'Fyret' },
  { id: 'dykker', name: 'Dykkerhjelm', from: 'Vraget' },
  { id: 'kaptajn', name: 'Kaptajnskasket', from: 'Stormhjørnet' },
  { id: 'maage', name: 'Mågehat', from: 'Tågebanken' },
];

const OWNED = 'bmo-hatte';
const EARNED = 'bmo-hatte-hav';
const WORN = 'bmo-hat';

let borrowed = null;

const known = id => HATS.some(hat => hat.id === id);

const readList = key => {
  try {
    const list = JSON.parse(storage.get(key));
    return Array.isArray(list) ? list : [];
  } catch (error) {
    return [];
  }
};

const readOwned = () => {
  const list = readList(OWNED);
  if (!list.every(known)) return [];
  return HATS.map(hat => hat.id).filter(id => list.includes(id));
};

const readEarned = () => {
  const list = readList(EARNED);
  return SEA_HATS.map(hat => hat.id).filter(id => list.includes(id));
};

const mine = id => readOwned().includes(id) || readEarned().includes(id);

export const hatById = id => [...HATS, ...SEA_HATS].find(hat => hat.id === id) || null;

export const ownedHats = () => readOwned();

export const earnedHats = () => readEarned();

export const nextHat = () => {
  const owned = readOwned();
  return HATS.find(hat => !owned.includes(hat.id)) || null;
};

export const cheeses = count => `${count} ${count === 1 ? 'ost' : 'oste'}`;

export const goalLine = bank => {
  const hat = nextHat();
  if (!hat) return 'Du har alle seks hatte. Nede i havnen er der mere at bruge ost på.';
  const missing = hat.price - bank;
  return missing > 0
    ? `Næste hat: ${hat.name}. Du mangler ${cheeses(missing)}.`
    : `Næste hat: ${hat.name}. Du har ost nok.`;
};

export function wornHat() {
  if (borrowed) return borrowed;
  const id = storage.get(WORN);
  return id && mine(id) ? id : null;
}

const announce = () =>
  document.dispatchEvent(
    new CustomEvent('hat:skift', { detail: { worn: wornHat(), owned: readOwned() } }),
  );

export function borrowHat(id) {
  borrowed = hatById(id) ? id : null;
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
  if (!mine(id) || !write(WORN, id)) return false;
  announce();
  return true;
}

export function earnHat(id) {
  const earned = readEarned();
  if (earned.includes(id) || !SEA_HATS.some(hat => hat.id === id)) return false;
  if (!write(EARNED, JSON.stringify([...earned, id]))) return false;
  write(WORN, id);
  announce();
  return true;
}

export function buyHat(id) {
  const hat = known(id) ? hatById(id) : null;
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
  if (event.key === null || [OWNED, EARNED, WORN].includes(event.key)) announce();
});
