import { fromTown } from './kit.js';

const HATS = [
  'fest',
  'bager',
  'nisse',
  'viking',
  'ost',
  'krone',
  'sydvest',
  'dykker',
  'kaptajn',
  'maage',
];

export default [
  fromTown('naut', 'bollenaut'),
  fromTown('ben', 'ben'),
  ...HATS.map(hat => fromTown(`hat-${hat}`, `hat-${hat}`)),
];
