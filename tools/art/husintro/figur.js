'use strict';
const { fromTown } = require('./dele.js');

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

module.exports = [
  fromTown('naut', 'bollenaut'),
  fromTown('ben', 'ben'),
  ...HATS.map(hat => fromTown(`hat-${hat}`, `hat-${hat}`)),
];
