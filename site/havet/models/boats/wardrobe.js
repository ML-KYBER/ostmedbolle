import { createModel } from '../kit.js';
import { discard } from './cloth.js';
import { figures } from './figures.js';
import { croissant } from './hull-croissant.js';
import { jolle } from './hull-jolle.js';
import { rugbroed } from './hull-rugbroed.js';
import { hookFor, lampAt } from './lantern.js';
import { addNet } from './net.js';
import { createPennant } from './pennant.js';
import { createSail } from './sails.js';
import { MAST, addTrim } from './trim.js';

const hulls = { jolle, rugbroed, croissant };

export const START = {
  hull: 'jolle',
  sail: 'ost',
  pennant: 'roed',
  figure: 'ingen',
  lantern: 1,
  net: false,
};

const swap = (parent, before, after) => {
  if (before) {
    parent.remove(before);
    discard(before);
  }
  parent.add(after);
};

const buildHull = ({ hull, figure, net }) => {
  const { build, spots, profile } = hulls[hull];
  const model = createModel();
  build(model);
  addTrim(model, { spots, profile });
  hookFor(model, spots.hook);
  figures[figure](model, spots.figure);
  if (net) addNet(model);
  return model.build();
};

const fit = ({ bow, stern, rudder, lantern, rig }, spots) => {
  bow.position.set(...spots.bow);
  stern.position.set(...spots.stern);
  rudder.position.set(...spots.knife);
  lantern.swing.position.set(...lampAt(spots.hook));
  lantern.light.position.set(0, 0.5, spots.bow[2]);
  rig.scale.setScalar(spots.sail ?? 1);
  rig.position.set(0, 0.94 + spots.rig, MAST.z);
};

const hang = ({ lantern }, mounted, level) => {
  const before = mounted.lamp;
  mounted.lamp = lantern.build(level);
  if (before) {
    lantern.swing.remove(before);
    discard(before);
  }
};

export const createWardrobe = parts => {
  const mounted = { worn: {}, hull: null, lamp: null, sail: null, pennant: null };

  const dress = wish => {
    const next = { ...START, ...mounted.worn, ...wish };
    const changed = (...keys) => keys.some(key => next[key] !== mounted.worn[key]);
    if (changed('hull', 'figure', 'net')) {
      const before = mounted.hull;
      mounted.hull = buildHull(next);
      swap(parts.group, before, mounted.hull);
      fit(parts, hulls[next.hull].spots);
    }
    if (changed('lantern')) hang(parts, mounted, next.lantern);
    if (changed('sail')) {
      const before = mounted.sail?.group;
      mounted.sail = createSail(next.sail);
      swap(parts.rig, before, mounted.sail.group);
      parts.starlight.userData.wanted = mounted.sail.glows;
      parts.starlight.visible = false;
    }
    if (changed('pennant')) {
      const before = mounted.pennant?.group;
      mounted.pennant = createPennant(next.pennant);
      swap(parts.vane, before, mounted.pennant.group);
    }
    mounted.worn = next;
  };

  return { mounted, dress };
};
