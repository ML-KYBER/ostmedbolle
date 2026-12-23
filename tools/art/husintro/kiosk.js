'use strict';
const { fromTown, star } = require('./dele.js');

const HATS = {
  fest: '43 -46 54 80',
  bager: '26 -45 88 82',
  nisse: '34 -36 96 73',
  viking: '13 -39 115 79',
  ost: '24 -41 87 80',
  krone: '27 -45 86 87',
};

module.exports = [
  ...Object.entries(HATS).map(([name, view]) => fromTown(name, `hat-${name}`, view)),
  ['glimt', '0 0 100 100', () => star()],
];
