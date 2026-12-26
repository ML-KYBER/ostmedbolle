import { buildFyr } from './fyr.js';
import { buildHavn } from './havn.js';
import { buildHvede } from './hvede.js';
import { buildKiosk } from './kiosk.js';
import { buildKraken } from './kraken.js';
import { buildOst } from './ost.js';
import { buildSael } from './sael.js';
import { buildSeks } from './seks.js';
import { buildSmoer } from './smoer.js';
import { buildStorm } from './storm.js';
import { buildUkendt } from './ukendt.js';
import { buildVrag } from './vrag.js';

const builders = {
  havn: buildHavn,
  fyr: buildFyr,
  ost: buildOst,
  smoer: buildSmoer,
  hvede: buildHvede,
  sael: buildSael,
  vrag: buildVrag,
  storm: buildStorm,
  seks: buildSeks,
  ukendt: buildUkendt,
  kiosk: buildKiosk,
  kraken: buildKraken,
};
export const buildPlace = id => builders[id]();
