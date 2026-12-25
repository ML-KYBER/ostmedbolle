import { addCheese, cheeseBank, spendCheese } from '../../assets/js/cheese/bank.js';
import { earnHat } from '../../assets/js/kiosk/hats.js';
import { storage } from '../../assets/js/core/utils.js';
import { dayKey } from './daily.js';
import { FACTS } from './facts.js';
import { GOODS, HATS_EARNED, PLAIN, REWARDS, goodOf } from './economy.js';
import { MISSIONS, PLACES, SIXES } from './places.js';

const KEY = 'bmo-hav';
const STREET_DAY = 'bmo-by-ost-dag';
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const PLACE_IDS = PLACES.map(place => place.id);
const ANIMAL_IDS = Object.keys(FACTS);
const GOOD_IDS = GOODS.map(good => good.id);

const fresh = () => ({
  trips: 0,
  met: false,
  found: ['havn', 'fyr'],
  glimpsed: [],
  done: {},
  animals: [],
  owned: [],
  wear: { ...PLAIN },
  best: null,
  bottles: { day: '', taken: [] },
  freight: { day: '', step: '' },
  told: [],
  calm: false,
});

const listOf = (value, allowed) =>
  Array.isArray(value) ? allowed.filter(id => value.includes(id)) : [];
const count = (value, most) => (Number.isInteger(value) && value >= 0 ? Math.min(value, most) : 0);
const text = (value, pattern) => (typeof value === 'string' && pattern.test(value) ? value : '');

const doneOf = value => {
  const done = {};
  for (const id of MISSIONS) {
    const entry = value?.[id];
    if (!entry) continue;
    done[id] = {
      perfect: Boolean(entry.perfect),
      helped: Boolean(entry.helped),
      day: text(entry.day, DAY),
    };
  }
  return done;
};

const wearOf = (value, owned) => {
  const wear = { ...PLAIN };
  for (const kind of Object.keys(PLAIN)) {
    const good = GOODS.find(item => item.kind === kind && item.wears === value?.[kind]);
    if (good && owned.includes(good.id)) wear[kind] = good.wears;
  }
  return wear;
};

const bestOf = value => {
  const ms = count(value?.ms, 600000),
    ghost = text(value?.ghost, /^[\x20-\x7e]{1,4000}$/);
  return ms ? { ms, ghost } : null;
};

const foundOf = value =>
  listOf([...fresh().found, ...(Array.isArray(value) ? value : [])], PLACE_IDS);

const bottlesOf = value => ({
  day: text(value?.day, DAY),
  taken: listOf(value?.taken, [0, 1, 2, 3, 4]),
});

const freightOf = value => ({
  day: text(value?.day, DAY),
  step: text(value?.step, /^(om-bord|leveret)$/),
});

const toldOf = value => {
  if (!Array.isArray(value)) return [];
  const keys = value.filter(key => typeof key === 'string' && /^[a-z0-9-]{1,40}$/.test(key));
  return [...new Set(keys)].slice(-200);
};

const clean = value => {
  if (!value || typeof value !== 'object') return fresh();
  const owned = listOf(value.owned, GOOD_IDS);
  return {
    trips: count(value.trips, 99999),
    met: Boolean(value.met),
    found: foundOf(value.found),
    glimpsed: listOf(value.glimpsed, PLACE_IDS),
    done: doneOf(value.done),
    animals: listOf(value.animals, ANIMAL_IDS),
    owned,
    wear: wearOf(value.wear, owned),
    best: bestOf(value.best),
    bottles: bottlesOf(value.bottles),
    freight: freightOf(value.freight),
    told: toldOf(value.told),
    calm: Boolean(value.calm),
  };
};

const load = () => {
  try {
    return clean(JSON.parse(storage.get(KEY)));
  } catch (error) {
    return fresh();
  }
};

let state = load();

const announce = what =>
  document.dispatchEvent(new CustomEvent('hav:skift', { detail: { what, state } }));

const save = (changes, what) => {
  state = { ...state, ...changes };
  storage.set(KEY, JSON.stringify(state));
  announce(what);
};

addEventListener('storage', event => {
  if (event.key !== null && event.key !== KEY) return;
  state = load();
  announce('fane');
});

export const sea = () => state;
export const isFound = id => state.found.includes(id);
export const isDone = id => Boolean(state.done[id]);
export const owns = id => state.owned.includes(id);
export const sixes = () => SIXES.filter(isDone);
export const isTold = key => state.told.includes(key);
export const built = () => new Set(state.owned.filter(id => goodOf(id).group === 'havn'));

const DATED = /-\d{4}-\d{2}-\d{2}$/;

export const tell = key => {
  if (isTold(key)) return false;
  const daily = DATED.test(key) ? key.replace(DATED, '') : null,
    kept = daily
      ? state.told.filter(old => !DATED.test(old) || old.replace(DATED, '') !== daily)
      : state.told;
  save({ told: [...kept, key].slice(-200) }, 'sagt');
  return true;
};

export const meetCaptain = () => state.met || save({ met: true }, 'moedt');
export const castOff = () => save({ trips: state.trips + 1 }, 'tur');
export const setCalm = on => save({ calm: Boolean(on) }, 'ro');

export const glimpse = id => {
  if (!PLACE_IDS.includes(id) || state.glimpsed.includes(id)) return false;
  save({ glimpsed: [...state.glimpsed, id] }, 'glimt');
  return true;
};

export const findPlace = id => {
  if (!PLACE_IDS.includes(id) || isFound(id)) return 0;
  save({ found: [...state.found, id] }, 'sted');
  addCheese(REWARDS.place, 'hav');
  return REWARDS.place;
};

const entryOf = (before, { perfect = false, helped = false }) => ({
  perfect: Boolean(before?.perfect || perfect),
  helped: Boolean(before ? before.helped && helped : helped),
  day: before?.day || dayKey(),
});

export const finishMission = (id, how = {}) => {
  if (!MISSIONS.includes(id)) return { first: false, cheese: 0, hat: null };
  const before = state.done[id],
    entry = entryOf(before, how);
  save({ done: { ...state.done, [id]: entry } }, 'mission');
  if (before) return { first: false, cheese: 0, hat: null };
  const cheese = REWARDS.mission[id],
    hat = HATS_EARNED[id] ?? null;
  addCheese(cheese, 'hav');
  if (hat) earnHat(hat);
  if (id === 'ost' && !storage.get(STREET_DAY)) storage.set(STREET_DAY, dayKey());
  return { first: true, cheese, hat };
};

export const logAnimal = id => {
  if (!ANIMAL_IDS.includes(id) || state.animals.includes(id)) return 0;
  const animals = [...state.animals, id],
    cheese = REWARDS.animal + (animals.length === ANIMAL_IDS.length ? REWARDS.book : 0);
  save({ animals }, 'dyr');
  addCheese(cheese, 'hav');
  return cheese;
};

export const takeSlice = whole => addCheese(whole ? REWARDS.wheel : REWARDS.slice, 'hav');

export const bottlesTaken = day => (state.bottles.day === day ? state.bottles.taken : []);

export const takeBottle = (day, index) => {
  const taken = bottlesTaken(day);
  if (taken.includes(index)) return 0;
  save({ bottles: { day, taken: [...taken, index] } }, 'flaske');
  addCheese(REWARDS.bottle, 'hav');
  return REWARDS.bottle;
};

export const freightStep = day => (state.freight.day === day ? state.freight.step : '');

export const loadFreight = day =>
  !freightStep(day) && save({ freight: { day, step: 'om-bord' } }, 'fragt');

export const deliverFreight = day => {
  if (freightStep(day) !== 'om-bord') return 0;
  save({ freight: { day, step: 'leveret' } }, 'fragt');
  addCheese(REWARDS.freight, 'hav');
  return REWARDS.freight;
};

export const saveRun = (ms, ghost) => {
  if (state.best && state.best.ms <= ms) return false;
  save({ best: bestOf({ ms: Math.round(ms), ghost }) }, 'tid');
  return true;
};

export const wearGood = id => {
  const good = goodOf(id);
  if (!good?.wears || !owns(id)) return false;
  const worn = state.wear[good.kind] === good.wears;
  save({ wear: { ...state.wear, [good.kind]: worn ? PLAIN[good.kind] : good.wears } }, 'pynt');
  return true;
};

export const buyGood = id => {
  const good = goodOf(id);
  if (!good || owns(id) || cheeseBank() < good.price) return false;
  if (!spendCheese(good.price, 'hav')) return false;
  save(
    {
      owned: GOOD_IDS.filter(item => item === id || owns(item)),
      wear: good.wears ? { ...state.wear, [good.kind]: good.wears } : state.wear,
    },
    'koeb',
  );
  return true;
};

export const nextGood = () =>
  GOODS.filter(good => !owns(good.id)).sort((a, b) => a.price - b.price)[0] ?? null;
