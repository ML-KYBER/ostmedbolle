export const REWARDS = {
  slice: 1,
  wheel: 5,
  place: 5,
  animal: 3,
  book: 40,
  bottle: 2,
  freight: 10,
  mission: { fyr: 15, sael: 15, ost: 20, smoer: 20, hvede: 20, vrag: 30, storm: 30, seks: 66 },
};

export const GOODS = [
  { id: 'vimpel-stribet', group: 'baad', kind: 'pennant', wears: 'stribet', price: 10 },
  { id: 'sejl-rugbroed', group: 'baad', kind: 'sail', wears: 'rugbroed', price: 30 },
  { id: 'net', group: 'baad', kind: 'gear', price: 35 },
  { id: 'lanterne', group: 'baad', kind: 'gear', price: 40 },
  { id: 'figur-and', group: 'baad', kind: 'figure', wears: 'and', price: 40 },
  { id: 'sejl-stribet', group: 'baad', kind: 'sail', wears: 'stribet', price: 45 },
  { id: 'horn', group: 'baad', kind: 'gear', price: 50 },
  { id: 'sejl-dannebrog', group: 'baad', kind: 'sail', wears: 'dannebrog', price: 60 },
  { id: 'figur-croissant', group: 'baad', kind: 'figure', wears: 'croissant', price: 60 },
  { id: 'sejl-stjerner', group: 'baad', kind: 'sail', wears: 'stjerner', price: 90 },
  { id: 'skrog-rugbroed', group: 'baad', kind: 'hull', wears: 'rugbroed', price: 140 },
  { id: 'skrog-croissant', group: 'baad', kind: 'hull', wears: 'croissant', price: 240 },
  { id: 'lygter', group: 'havn', kind: 'harbour', price: 25 },
  { id: 'baenk', group: 'havn', kind: 'harbour', price: 40 },
  { id: 'flag', group: 'havn', kind: 'harbour', price: 60 },
  { id: 'ostebod', group: 'havn', kind: 'harbour', price: 80 },
  { id: 'statue', group: 'havn', kind: 'harbour', price: 150 },
];

export const PLAIN = { hull: 'jolle', sail: 'ost', pennant: 'roed', figure: 'ingen' };

export const HATS_EARNED = { fyr: 'sydvest', vrag: 'dykker', storm: 'kaptajn', seks: 'maage' };

export const HULLS = {
  jolle: { speed: 1, turn: 1, calm: 1 },
  rugbroed: { speed: 0.96, turn: 0.86, calm: 0.62 },
  croissant: { speed: 1.12, turn: 1.12, calm: 1.1 },
};

export const BUTTERED = 1.12;

export const goodOf = id => GOODS.find(good => good.id === id) ?? null;
