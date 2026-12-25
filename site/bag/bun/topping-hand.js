import * as THREE from '../../assets/three/three.module.min.js';
import { createHandGrains } from './hand-grains.js';
import { createHandHoney } from './hand-honey.js';
import { createHandJam } from './hand-jam.js';
import { LAYERS } from '../stage/toon-kit.js';

export const createToppingHand = kit => {
  const group = new THREE.Group();
  group.name = 'topping-hand';
  group.visible = false;
  const rest = { level: 0, scale: 1 };
  const made = {};
  let id = null;

  const addToGroup = object => group.add(kit.layer(object, LAYERS.topping));

  const builders = {
    peber: () => createHandGrains(kit, 'peber', addToGroup),
    salt: () => createHandGrains(kit, 'salt', addToGroup),
    honning: () => createHandHoney(kit, addToGroup),
    syltetoej: () => createHandJam(kit, addToGroup),
  };
  const get = kind => (made[kind] ??= builders[kind]());

  const clear = () => {
    id = null;
    group.visible = false;
    for (const topping of Object.values(made)) topping.clear();
  };

  return {
    group,
    rest,
    get id() {
      return id;
    },
    get count() {
      return made[id]?.count ?? 0;
    },
    begin: kind => {
      if (id !== kind) clear();
      id = kind;
    },
    clear,
    addGrain: (kind, x, z) => get(kind).add(x, z),
    addDrop: (x, z, size) => get('syltetoej').add(x, z, size),
    pushHoney: (x, z) => get('honning').push(x, z),
    runHoney: (width, amount) => get('honning').run(width, amount),
  };
};
