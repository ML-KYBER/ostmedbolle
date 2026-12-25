export const DOUGHS = [
  { id: 'hvede', label: 'Hvede' },
  { id: 'fuldkorn', label: 'Fuldkorn' },
  { id: 'surdej', label: 'Surdej' },
  { id: 'brioche', label: 'Brioche' },
];

export const CUTS = [
  { id: 'hel', label: 'Hel' },
  { id: 'halv', label: 'Halv' },
  { id: 'ristet', label: 'Ristet' },
];

export const BUTTERS = [
  { id: 'nej', label: 'Nej' },
  { id: 'tyndt', label: 'Tyndt' },
  { id: 'tykt', label: 'Tykt' },
  { id: 'smeltet', label: 'Smeltet' },
];

export const CHEESES = [
  { id: 'mild', label: 'Mild' },
  { id: 'lagret', label: 'Lagret' },
  { id: 'ekstra', label: 'Ekstra lagret' },
  { id: 'gammel', label: 'Gammel' },
  { id: 'vegansk', label: 'Vegansk' },
];

export const TOPPINGS = [
  { id: 'ingen', label: 'Ingen' },
  { id: 'peber', label: 'Peber' },
  { id: 'salt', label: 'Salt' },
  { id: 'honning', label: 'Honning' },
  { id: 'syltetoej', label: 'Syltetøj' },
];

export const MADE_ORDER = ['dough', 'proofed', 'baked', 'cut', 'buttered', 'cheesed', 'topped'];

export const RANGES = {
  proof: { min: 0, max: 10, step: 1 },
  temp: { min: 150, max: 260, step: 5 },
  minutes: { min: 5, max: 40, step: 1 },
  thickness: { min: 1, max: 8, step: 1 },
};

export const DEFAULTS = {
  dough: 0,
  proof: 3,
  temp: 200,
  minutes: 15,
  cut: 1,
  butter: 0,
  cheese: 0,
  thickness: 4,
  topping: 0,
};

export const pick = (list, index) => list[index] ?? list[0];

export const proofText = hours => (hours === 1 ? '1 time' : `${hours} timer`);
export const ovenText = (temp, minutes) => `${temp} °C i ${minutes} min.`;
export const thicknessText = mm => `${mm} mm`;
