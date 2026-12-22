export const SEA = { west: -325, east: 325, north: -610, south: 28 };

export const PLACES = [
  { id: 'havn', name: 'Bollehavnen', x: 0, z: 0, turn: Math.PI, shore: 24, kind: 'havn' },
  { id: 'fyr', name: 'Fyret', x: -78, z: -112, turn: 0.35, shore: 11, kind: 'land' },
  { id: 'ost', name: 'Ostøen', x: 98, z: -168, turn: -0.4, shore: 26, kind: 'land' },
  { id: 'smoer', name: 'Smørholm', x: -205, z: -222, turn: 0.7, shore: 20, kind: 'land' },
  { id: 'sael', name: 'Sælbanken', x: 2, z: -282, turn: 0, shore: 15, kind: 'hav' },
  { id: 'hvede', name: 'Hveden', x: 212, z: -306, turn: -0.7, shore: 28, kind: 'hav' },
  { id: 'vrag', name: 'Vraget', x: -138, z: -392, turn: 0.4, shore: 14, kind: 'hav' },
  { id: 'storm', name: 'Stormhjørnet', x: 232, z: -478, turn: -0.5, shore: 12, kind: 'hav' },
  { id: 'seks', name: 'Tågebanken', x: 24, z: -512, turn: 0, shore: 5, kind: 'hav' },
  { id: 'ukendt', name: 'Øen uden navn', x: -272, z: -66, turn: 1.1, shore: 6, kind: 'hemmelig' },
];

export const MISSIONS = ['fyr', 'ost', 'smoer', 'hvede', 'sael', 'vrag', 'storm', 'seks'];
export const GRADES = { ost: 'ost', smoer: 'smor', hvede: 'bolle' };
export const SIXES = Object.keys(GRADES);

const byId = new Map(PLACES.map(place => [place.id, place]));

export const placeOf = id => byId.get(id) ?? null;

export const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

export const bearing = (from, to) => Math.atan2(-(to.x - from.x), -(to.z - from.z));

const WINDS = ['nord', 'nordvest', 'vest', 'sydvest', 'syd', 'sydøst', 'øst', 'nordøst'];

export const windName = (from, to) => {
  const part = Math.round(bearing(from, to) / (Math.PI / 4));
  return WINDS[((part % 8) + 8) % 8];
};
