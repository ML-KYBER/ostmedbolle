export const NAME_MIN = 3;
export const NAME_MAX = 12;

const LETTERS = 'A-Za-z0-9ÆØÅÄÖÜÉæøåäöüé';
const SHAPE = new RegExp(`^[${LETTERS}]+(?:[ -][${LETTERS}]+)?$`);
const LOOKALIKES = { 0: 'o', 1: 'l', i: 'l', 5: 's' };

export const normalizeName = value => String(value).normalize('NFKC');

export function validName(value) {
  if (typeof value !== 'string') return false;
  const name = normalizeName(value);
  const length = [...name].length;
  return length >= NAME_MIN && length <= NAME_MAX && SHAPE.test(name);
}

export function foldName(value) {
  return normalizeName(value)
    .toLowerCase()
    .replace(/[ -]/g, '')
    .replace(/[01i5]/g, char => LOOKALIKES[char]);
}

export const sameName = (a, b) => foldName(a) === foldName(b);

export const typedName = value => normalizeName(value).trim();

export const keepNameCharacters = value =>
  normalizeName(value).replace(new RegExp(`[^${LETTERS} -]`, 'g'), '');
