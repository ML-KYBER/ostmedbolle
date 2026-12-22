import { andet } from './andet.js';
import { edderfugl } from './edderfugl.js';
import { hollandaise } from './hollandaise.js';
import { hornfisk } from './hornfisk.js';
import { krabbe } from './krabbe.js';
import { maage } from './maage.js';
import { marsvin } from './marsvin.js';
import { oern } from './oern.js';
import { pukkelhval } from './pukkelhval.js';
import { graasael, spaettet } from './saeler.js';
import { skarv } from './skarv.js';
import { svane } from './svane.js';
import { vandmand } from './vandmand.js';

const animals = {
  marsvin,
  spaettet,
  graasael,
  hornfisk,
  pukkelhval,
  edderfugl,
  svane,
  skarv,
  maage,
  oern,
  vandmand,
  krabbe,
  andet,
  hollandaise,
};

export const buildAnimal = id => animals[id]();
