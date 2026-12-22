'use strict';

const VIEW = '0 0 32 32',
  INKED = 'currentColor';
const stroke = (d, width = 3) =>
  `<path d="${d}" fill="none" stroke="${INKED}" stroke-width="${width}"/>`;
const solid = (d, width = 2) =>
  `<path d="${d}" fill="${INKED}" stroke="${INKED}" stroke-width="${width}"/>`;
const speaker = () => solid('M5,12.500H9.800L16,7.500V24.500L9.800,19.500H5Z', 2.2);

const horn = () =>
  stroke('M9,13.500Q17,13 23,6.500V25.500Q17,19 9,18.500Z') +
  stroke('M4.500,13V19') +
  stroke('M12,19.500L13.500,26H17.500L16.500,20.500') +
  stroke('M27.500,12.500Q29.300,16 27.500,19.500', 2.8);
const glasses = () =>
  stroke('M7.500,8.500H12.500V22H4.500V16Z') +
  stroke('M24.500,8.500H19.500V22H27.500V16Z') +
  stroke('M12.500,14H19.500') +
  stroke('M4.500,26H12.500M19.500,26H27.500');
const chart = () =>
  stroke('M4.500,9L12,6L20,9L27.500,6V23L20,26L12,23L4.500,26Z') + stroke('M12,6V23M20,9V26', 2.8);
const sound = () =>
  speaker() +
  stroke('M20.500,12.300A5.400,5.400 0 0 1 20.500,19.700M23.900,9A10,10 0 0 1 23.900,23', 3);
const silent = () => speaker() + stroke('M21,12.500L28,19.500M28,12.500L21,19.500', 3);
const board = () =>
  stroke('M4.500,6.500H27.500V20.500H4.500Z') +
  stroke('M9.500,21V27M22.500,21V27') +
  stroke('M9.500,11.500H15M9.500,15.500H13', 2.6) +
  solid('M19,11H23V15.500H19Z', 1.6);
const book = () =>
  stroke(
    'M16,9Q11.500,5.500 4.500,6.500V24Q11.500,23 16,26.500Q20.500,23 27.500,24V6.500Q20.500,5.500 16,9Z',
  ) +
  stroke('M16,9V26') +
  stroke('M8.500,11.500Q10.500,11.300 12,12M20,12Q21.500,11.300 23.500,11.500', 2.4);

module.exports = [
  ['ikon-horn', VIEW, horn],
  ['ikon-kikkert', VIEW, glasses],
  ['ikon-kort', VIEW, chart],
  ['ikon-lyd', VIEW, sound],
  ['ikon-stille', VIEW, silent],
  ['ikon-tavle', VIEW, board],
  ['ikon-bog', VIEW, book],
];
