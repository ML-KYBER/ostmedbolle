import { DEFAULTS } from './bake-options.js';
import { normalize } from './bake-rules.js';

const FIELDS = [
  ['d', 'dough'],
  ['h', 'proof'],
  ['s', 'cut'],
  ['b', 'butter'],
  ['c', 'cheese'],
  ['m', 'thickness'],
  ['t', 'topping'],
];

export const encodeSeed = choices => {
  const c = normalize(choices);
  const parts = FIELDS.map(([key, field]) => [key, c[field]]);
  parts.splice(2, 0, ['o', `${c.temp}-${c.minutes}`]);
  return parts.map(([key, value]) => `${key}=${value}`).join('&');
};

export const decodeSeed = hash => {
  const params = new URLSearchParams(String(hash ?? '').replace(/^#/, ''));
  const read = key => {
    const value = params.get(key);
    return /^\d+$/.test(value ?? '') ? Number(value) : undefined;
  };
  const oven = /^(\d{2,3})-(\d{1,2})$/.exec(params.get('o') ?? '');
  const raw = { ...DEFAULTS };
  for (const [key, field] of FIELDS) {
    const value = read(key);
    if (value !== undefined) raw[field] = value;
  }
  if (oven) {
    raw.temp = Number(oven[1]);
    raw.minutes = Number(oven[2]);
  }
  return normalize(raw);
};

export const hasSeed = hash => /(^|[#&])d=\d/.test(String(hash ?? ''));
