import { h } from '../core/dom.js';

/** A fingerprint large enough to read aloud, in groups of four. */
export const printBlock = print =>
  h(
    'p.aftryk-felt',
    print.split(' ').map(group => [h('span', group), ' ']),
  );
