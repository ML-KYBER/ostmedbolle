import * as H from '../sea/hand.js';

const { line, num, soft } = H;

const WATER = [
  'var(--havn-vand-1, #9AD5F3)',
  'var(--havn-vand-2, #74C3EF)',
  'var(--havn-vand-3, #53ABDF)',
];
const FOAM = 'var(--havn-skum, #F4FBFE)';
const WIDE = 1280;
const HIGH = 194;

/** A stretch of the harbour's own water, which fits on its left end and on itself. */
const sea = () => {
  const wave = ([x, y, s]) =>
    line(
      `M${x},${y}q${num(8 * s)},${num(-7 * s)} ${num(16 * s)},0t${num(16 * s)},0`,
      num(2.6 * s),
      FOAM,
    );
  return (
    soft(`M0,0H${WIDE + 1}V${HIGH}H0Z`, WATER[0]) +
    soft(`M0,40Q200,30 420,41T840,40T${WIDE + 1},40V${HIGH}H0Z`, WATER[1]) +
    soft(`M0,100Q220,90 460,102T900,99T${WIDE + 1},100V${HIGH}H0Z`, WATER[2]) +
    [
      [90, 18, 0.6],
      [330, 26, 0.7],
      [610, 16, 0.6],
      [860, 24, 0.7],
      [1120, 18, 0.6],
      [60, 74, 0.9],
      [290, 66, 1],
      [540, 78, 0.9],
      [780, 68, 1],
      [1030, 76, 1],
      [1210, 64, 0.8],
      [160, 140, 1.3],
      [410, 162, 1.4],
      [660, 134, 1.3],
      [900, 158, 1.4],
      [1160, 138, 1.3],
    ]
      .map(wave)
      .join('')
  );
};

export default [['aabent-hav', `0 0 ${WIDE} ${HIGH}`, sea, false]];
