import * as THREE from '../assets/three/three.module.min.js';
import { BUTTERS, CHEESES, CUTS, DOUGHS, TOPPINGS } from './bake-options.js';
import { browning, proofWindow } from './bake-rules.js';
import { createDome, createSeeds } from './bun-body.js';
import { SMOKE_COLOUR, STEAM_COLOUR } from './bun-colours.js';
import { createCrust } from './bun-crust.js';
import { createButter, createCheese, sliceHeight } from './bun-layers.js';
import { createPuffs } from './bun-puffs.js';
import { bunForm, faceOf } from './bun-shape.js';
import { createToppings } from './bun-toppings.js';
import { LAYERS, colour } from './toon-kit.js';

export const MADE = ['dough', 'proofed', 'baked', 'cut', 'buttered', 'cheesed', 'topped'];
const BURNT = 2.2;
const RATES = { proof: 5, amount: 2.4, mm: 9, risen: 4, baked: 3, open: 5, toast: 3 };
const LAYER_RATE = 7;
const LID_NORMAL = new THREE.Vector3(-0.3, 0.74, 0.6).normalize();
const DOWN = new THREE.Vector3(0, -1, 0);

export const createBun = kit => {
  const group = new THREE.Group();
  group.name = 'bun';
  const body = new THREE.Group();
  group.add(body);
  const crust = createCrust(kit);
  const whole = createDome('whole', crust.material),
    bottom = createDome('bottom', crust.material),
    lid = createDome('lid', crust.material);
  for (const dome of [whole, bottom, lid]) kit.outline(dome.mesh);
  const lidPivot = new THREE.Group();
  lidPivot.name = 'lid-pivot';
  lidPivot.add(lid.mesh);
  const seeds = createSeeds(kit, colour([180, 122, 62]), colour([243, 226, 198]));
  const butter = createButter(kit),
    cheese = createCheese(kit),
    toppings = createToppings(kit),
    stack = new THREE.Group();
  stack.name = 'stack';
  stack.add(butter.group, cheese.mesh, toppings.group);
  const shadow = kit.shadow(1),
    lidShadow = kit.shadow(1);
  shadow.renderOrder = -2;
  lidShadow.name = 'lid-shadow';
  lidShadow.position.y = 0.002;
  const steam = createPuffs(kit, STEAM_COLOUR, { lined: false }),
    smoke = createPuffs(kit, SMOKE_COLOUR);
  steam.mesh.name = 'steam';
  smoke.mesh.name = 'smoke';
  for (const item of [whole.mesh, bottom.mesh, lid.mesh, seeds.mesh]) kit.layer(item, LAYERS.body);
  kit.layer(butter.group, LAYERS.butter);
  kit.layer(cheese.mesh, LAYERS.cheese);
  kit.layer(steam.mesh, LAYERS.puff);
  kit.layer(smoke.mesh, LAYERS.puff);
  body.add(whole.mesh, bottom.mesh, lidPivot, stack);
  group.add(shadow, lidShadow, steam.mesh, smoke.mesh);

  const now = { proof: 0, amount: 0, mm: 4, risen: 0, baked: 0, open: 0, toast: 0 };
  const goal = { ...now };
  const layers = { butter: 0, cheese: 0, topping: 0 };
  const layerGoal = { ...layers };
  let ids = {
      doughId: 'hvede',
      cutId: 'halv',
      butterId: 'nej',
      cheeseId: 'mild',
      toppingId: 'ingen',
    },
    made = 'dough',
    proofRange = [2, 4],
    dirty = true,
    squash = 0,
    squashClock = 0,
    breath = 0,
    clock = 0,
    steamLeft = 0,
    puffClock = 0,
    form = null;
  const closed = new THREE.Quaternion(),
    leaning = new THREE.Quaternion().setFromUnitVectors(DOWN, LID_NORMAL);

  const layout = () => {
    form = bunForm({
      doughId: ids.doughId,
      proof: now.proof,
      window: proofRange,
      amount: now.amount,
      risen: now.risen,
      baked: now.baked,
    });
    const face = faceOf(form),
      open = now.open,
      split = open > 0.001,
      isWhole = ids.cutId === 'hel' || !split;
    whole.mesh.visible = !split;
    bottom.mesh.visible = split;
    lidPivot.visible = split;
    if (split) {
      bottom.shape(form);
      lid.shape(form);
      const ease = open * open * (3 - 2 * open),
        rest = face.radius * Math.sqrt(1 - LID_NORMAL.y ** 2) + 0.02;
      lidPivot.quaternion.slerpQuaternions(closed, leaning, ease);
      lidPivot.position.set(
        face.radius * 0.66 * ease,
        face.y + (rest - face.y) * ease + Math.sin(Math.PI * ease) * 0.35,
        -face.radius * 0.62 * ease,
      );
      lidShadow.visible = ease > 0.3;
      lidShadow.scale.set(face.radius * 0.92, 1, face.radius * 0.6);
      lidShadow.position.x = lidPivot.position.x + face.radius * 0.2;
      lidShadow.position.z = lidPivot.position.z + face.radius * 0.36;
    } else {
      whole.shape(form);
      lidShadow.visible = false;
    }
    if (ids.doughId === 'fuldkorn') {
      const host = split ? lid.mesh : whole.mesh;
      if (seeds.mesh.parent !== host) host.add(seeds.mesh);
      seeds.place(form, split);
      seeds.mesh.visible = true;
    } else seeds.mesh.visible = false;
    shadow.scale.set(form.radius * 1.02, 1, form.radius * 0.94);
    shadow.position.x = form.radius * 0.16;
    shadow.position.z = form.radius * 0.14;
    crust.paint({
      doughId: ids.doughId,
      amount: now.amount,
      baked: now.baked,
      toast: now.toast,
      butterId: butter.owns(ids.butterId, isWhole) ? 'nej' : ids.butterId,
      whole: isWhole,
      buttered: layers.butter,
    });
    const base = isWhole ? form.height : face.y,
      radius = isWhole ? form.radius * 0.72 : face.radius,
      lift = butter.shape({
        butterId: ids.butterId,
        amount: layers.butter,
        radius,
        base,
        form: isWhole ? form : null,
        soak: now.toast,
      });
    cheese.mesh.visible = layers.cheese > 0.01;
    const slice = sliceHeight(now.mm);
    if (cheese.mesh.visible) {
      cheese.shape({
        cheeseId: ids.cheeseId,
        mm: now.mm,
        radius: isWhole ? form.radius * 0.8 : face.radius,
        base: base + lift,
        form: isWhole ? form : null,
      });
      cheese.mesh.position.set(radius * 0.07, (1 - layers.cheese) ** 2 * 0.8, -radius * 0.07);
      cheese.mesh.rotation.y = 0.32;
    }
    toppings.show(
      ids.toppingId,
      layers.topping,
      base + lift + slice + (isWhole ? 0.01 : 0),
      isWhole ? 0.62 : face.radius / 0.62,
    );
    toppings.group.position.x = cheese.mesh.position.x;
    toppings.group.position.z = cheese.mesh.position.z;
    group.userData.form = form;
    group.userData.face = { y: face.y, radius: face.radius, whole: isWhole };
    dirty = false;
  };

  const approach = (store, target, key, rate, dt) => {
    const gap = target[key] - store[key];
    if (Math.abs(gap) < 0.0015) {
      if (gap === 0) return false;
      store[key] = target[key];
      return true;
    }
    store[key] += gap * Math.min(1, rate * dt);
    return true;
  };

  const show = (bake, stage, instant = false) => {
    const index = Math.max(0, MADE.indexOf(stage)),
      next = {
        doughId: DOUGHS[bake.dough].id,
        cutId: CUTS[bake.cut].id,
        butterId: BUTTERS[bake.butter].id,
        cheeseId: CHEESES[bake.cheese].id,
        toppingId: TOPPINGS[bake.topping].id,
      },
      opening = index >= 3 && next.cutId !== 'hel',
      landed =
        stage !== made ||
        Object.keys(next).some(key => next[key] !== ids[key]) ||
        (opening ? 1 : 0) !== goal.open;
    if (goal.proof !== bake.proof || (index >= 1 ? 1 : 0) !== goal.risen) breath = 1;
    if (opening && !goal.open && !instant) steamLeft = next.cutId === 'ristet' ? 3.2 : 2.2;
    if (!opening) {
      steamLeft = 0;
      steam.clear();
    }
    ids = next;
    made = stage;
    proofRange = proofWindow(bake.dough);
    goal.proof = bake.proof;
    goal.amount = browning(bake);
    goal.mm = bake.thickness;
    goal.risen = index >= 1 ? 1 : 0;
    goal.baked = index >= 2 ? 1 : 0;
    goal.open = opening ? 1 : 0;
    goal.toast = index >= 3 && next.cutId === 'ristet' ? 1 : 0;
    layerGoal.butter = index >= 4 && next.butterId !== 'nej' ? 1 : 0;
    layerGoal.cheese = index >= 5 ? 1 : 0;
    layerGoal.topping = index >= 6 && next.toppingId !== 'ingen' ? 1 : 0;
    if (instant) {
      Object.assign(now, goal);
      Object.assign(layers, layerGoal);
      breath = 0;
      squash = 0;
      steamLeft = 0;
      steam.clear();
      smoke.clear();
    } else if (landed) {
      squash = 1;
      squashClock = 0;
    }
    dirty = true;
    if (instant) layout();
  };

  const step = (dt, still = false) => {
    let busy = dirty;
    for (const key of Object.keys(RATES))
      busy = approach(now, goal, key, still ? 1e6 : RATES[key], dt) || busy;
    for (const key of Object.keys(layers))
      busy = approach(layers, layerGoal, key, still ? 1e6 : LAYER_RATE, dt) || busy;
    if (busy) layout();
    clock += dt;
    let moving = busy;
    if (!still) {
      if (squash > 0) {
        squashClock += dt;
        squash = Math.exp(-5 * squashClock) > 0.02 ? 1 : 0;
        moving = true;
      }
      if (breath > 0) {
        breath = Math.max(0, breath - dt / 3.5);
        moving = true;
      }
      const bounce = squash ? Math.exp(-5 * squashClock) * Math.cos(17 * squashClock) : 0,
        swell = breath * Math.sin(clock * 4.4) * 0.022,
        wide = 1 + 0.07 * bounce + swell;
      body.scale.set(wide, 1 - 0.13 * bounce - swell, wide);
      puffClock -= dt;
      const burnt = now.baked > 0.9 && now.amount >= BURNT,
        top = form ? form.height : 0.6;
      if (steamLeft > 0) {
        steamLeft -= dt;
        if (puffClock <= 0) {
          steam.emit(Math.sin(clock * 7) * 0.22, top * 0.5, Math.cos(clock * 5) * 0.12, 0.12);
          puffClock = 0.22;
        }
      } else if (burnt && puffClock <= 0) {
        smoke.emit(Math.sin(clock * 6) * 0.25, top * 0.8, Math.cos(clock * 4) * 0.1, 0.13);
        puffClock = 0.3;
      }
      moving = steam.step(dt) || moving;
      moving = smoke.step(dt) || moving;
      moving = moving || steamLeft > 0 || burnt;
    } else body.scale.setScalar(1);
    return moving;
  };

  group.userData.parts = {
    whole: whole.mesh,
    bottom: bottom.mesh,
    lid: lid.mesh,
    lidPivot,
    butter: butter.group,
    cheese: cheese.mesh,
    topping: toppings.group,
    seeds: seeds.mesh,
    steam: steam.mesh,
    smoke: smoke.mesh,
    shadow,
    body,
  };

  return {
    group,
    show,
    step,
    bump: () => {
      squash = 1;
      squashClock = 0;
    },
    get made() {
      return made;
    },
    dispose: () => {
      for (const dome of [whole, bottom, lid]) dome.dispose();
    },
  };
};
