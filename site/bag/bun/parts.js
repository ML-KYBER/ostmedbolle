import * as THREE from '../../assets/three/three.module.min.js';
import { createDome } from './body.js';
import { createButter } from './butter.js';
import { createCheese } from './cheese.js';
import { createCrust } from './crust.js';
import { createSmoke, createSteam } from './puffs.js';
import { createSeeds } from './seeds.js';
import { createToppings } from './toppings.js';
import { LAYERS, colour } from '../stage/toon-kit.js';

const SEED = [180, 122, 62];
const FLAKE = [243, 226, 198];

const createShadows = kit => {
  const shadow = kit.shadow(1);
  const lidShadow = kit.shadow(1);
  shadow.renderOrder = -2;
  lidShadow.name = 'lid-shadow';
  lidShadow.position.y = 0.002;
  return { shadow, lidShadow };
};

export const createParts = kit => {
  const group = new THREE.Group();
  group.name = 'bun';
  const body = new THREE.Group();
  group.add(body);
  const crust = createCrust(kit);
  const whole = createDome('whole', crust.material);
  const bottom = createDome('bottom', crust.material);
  const lid = createDome('lid', crust.material);
  for (const dome of [whole, bottom, lid]) kit.outline(dome.mesh);
  const lidPivot = new THREE.Group();
  lidPivot.name = 'lid-pivot';
  lidPivot.add(lid.mesh);
  const seeds = createSeeds(kit, colour(SEED), colour(FLAKE));
  const butter = createButter(kit);
  const cheese = createCheese(kit);
  const toppings = createToppings(kit);
  const stack = new THREE.Group();
  stack.name = 'stack';
  stack.add(butter.group, cheese.mesh, toppings.group);
  const { shadow, lidShadow } = createShadows(kit);
  const steam = createSteam(kit);
  const smoke = createSmoke(kit);
  for (const mesh of [whole.mesh, bottom.mesh, lid.mesh, seeds.mesh]) kit.layer(mesh, LAYERS.body);
  kit.layer(butter.group, LAYERS.butter);
  kit.layer(cheese.mesh, LAYERS.cheese);
  kit.layer(steam.mesh, LAYERS.puff);
  kit.layer(smoke.mesh, LAYERS.puff);
  body.add(whole.mesh, bottom.mesh, lidPivot, stack);
  group.add(shadow, lidShadow, steam.mesh, smoke.mesh);
  group.userData.parts = {
    whole: whole.mesh,
    bottom: bottom.mesh,
    lid: lid.mesh,
    lidPivot,
    butter: butter.group,
    cheese: cheese.mesh,
    topping: toppings.group,
  };
  return {
    group,
    body,
    crust,
    whole,
    bottom,
    lid,
    lidPivot,
    seeds,
    butter,
    cheese,
    toppings,
    shadow,
    lidShadow,
    steam,
    smoke,
  };
};
