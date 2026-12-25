import * as THREE from '../../assets/three/three.module.min.js';
import { wornHat } from '../../assets/js/kiosk/hats.js';
import { TOPPINGS } from '../bake/options.js';
import { JAM_COLOUR } from '../bun/colours.js';
import { createRay, gap } from './board-ray.js';
import { watchControls } from './control-watch.js';
import { createFall } from './grain-fall.js';
import { createMotion, inQuad, outCubic } from './motion.js';
import { watchPointer } from './pointer-input.js';
import { onTop } from './prop-parts.js';
import { createPulse } from './pulse.js';
import { createSpace } from './space.js';
import { SHELF, createShelf } from './topping-shelf.js';

const IDS = TOPPINGS.map(topping => topping.id);
const HINTS = [
  'Tryk på det, du vil lægge på. Eller vælg ingen.',
  'Tryk på bollen for at kværne peber.',
  'Træk hen over bollen for at drysse salt.',
  'Tegn på bollen med skeen.',
  'Tryk på bollen for at lægge en klat syltetøj på.',
];
const SHELF_HIT = { y: 56 };
const CHEER_MS = 1200;
const SALT_EVERY = 12;
const PEPPER_TAP = 13;
const HAND_HEIGHT = 0.34;
const DROP_SECONDS = 0.26;
const HONEY_RUN = 0.9;
const HONEY_FROM = 0.03;
const HONEY_TO = 0.044;

export const mount = ctx => {
  const { stage, still } = ctx;
  const { carrier, bun } = stage,
    topGroup = bun.userData.parts.topping,
    stack = topGroup.parent,
    hand = topGroup.userData.hand,
    space = createSpace(stage),
    motion = createMotion(stage, still),
    pulse = createPulse(stage, space, motion),
    ray = createRay(stage),
    shelf = createShelf(stage, space, ray, carrier),
    hands = shelf.tools.hand;
  const drop = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 8), stage.kit.toon(JAM_COLOUR));
  drop.visible = false;
  onTop(stage, drop);
  carrier.add(drop);

  let tool = ctx.picked.has('topping') ? ctx.bake.topping : -1,
    mode = null,
    cheer = 0,
    shake = null,
    hideHand = 0,
    travelled = 0,
    last = null;

  const faceRadius = () => {
    const face = bun.userData.face,
      form = bun.userData.form;
    return face.whole ? form.radius * 0.72 : face.radius;
  };

  const spot = point => {
    const local = ray.onPlane(stack, hand.rest.level, point.x, point.y);
    if (!local) return null;
    return { x: local.x, z: local.z, inside: Math.hypot(local.x, local.z) <= faceRadius() * 1.02 };
  };

  const floor = () => hand.rest.level + 0.014 * hand.rest.scale;
  const toGroup = (x, z) => ({
    x: (x - topGroup.position.x) / hand.rest.scale,
    z: (z - topGroup.position.z) / hand.rest.scale,
  });

  const react = pose => {
    ctx.people?.apprentice(wornHat(), pose);
    clearTimeout(cheer);
    if (pose !== 'idle') cheer = setTimeout(() => react('idle'), CHEER_MS);
  };

  const commit = index => {
    const id = IDS[index];
    if (hand.id !== id) {
      hand.begin(id);
      ctx.set({ topping: index });
      ctx.done();
      watch.remember();
      react('cheer');
    }
  };

  const showHand = (name, x, y, z, rise = HAND_HEIGHT) => {
    clearTimeout(hideHand);
    const item = hands[name];
    item.visible = true;
    item.position.set(x, y + rise, z);
    stage.wake();
  };
  const putAway = (name, ms = 380) => {
    clearTimeout(hideHand);
    hideHand = setTimeout(
      () => {
        hands[name].visible = false;
        stage.wake();
      },
      still ? 0 : ms,
    );
  };

  const landed = grain => {
    const at = toGroup(grain.x, grain.z);
    hand.addGrain(grain.kind, at.x, at.z, grain.size);
    ctx.cue?.('grain-land', grain.kind === 'peber' ? 0.6 : 0.3);
    stage.wake();
  };
  const fall = createFall(stage, motion, stack, landed);

  const grind = at => {
    commit(1);
    showHand('peber', at.x, hand.rest.level, at.z);
    ctx.cue?.('grinder-turn', 1);
    if (!still)
      motion.tween(0.3, part => {
        hands.peber.rotation.y = part * 1.2;
      });
    fall.spawn('peber', at.x, at.z, {
      floor: floor(),
      height: hand.rest.level + 0.5,
      spread: faceRadius() * 0.5,
      count: PEPPER_TAP,
    });
    putAway('peber', 700);
  };

  const sprinkle = (at, speed) => {
    commit(2);
    showHand('salt', at.x, hand.rest.level, at.z, 0.4);
    hands.salt.rotation.z = -0.5;
    if (at.inside)
      fall.spawn('salt', at.x, at.z, {
        floor: floor(),
        height: hand.rest.level + 0.42,
        spread: faceRadius() * 0.18,
        count: 3,
      });
    ctx.cue?.('salt-shake', Math.min(1, speed));
  };

  const drawHoney = at => {
    showHand('honning', at.x, hand.rest.level, at.z, 0.05);
    if (!at.inside) return;
    commit(3);
    const point = toGroup(at.x, at.z);
    if (hand.honey.push(point.x, point.z)) {
      stage.wake();
      ctx.cue?.('honey-draw', Math.min(1, hand.honey.length / 40));
    }
  };

  const runHoney = () => {
    putAway('honning', 200);
    if (!hand.honey.length) return;
    ctx.cue?.('honey-run', 1);
    if (still) return;
    motion.tween(
      HONEY_RUN,
      part => {
        hand.honey.radius(HONEY_FROM + (HONEY_TO - HONEY_FROM) * part);
        hand.honey.drip(0.12 * part, HONEY_FROM + (HONEY_TO - HONEY_FROM) * part);
        stage.wake();
      },
      { ease: outCubic },
    );
  };

  const dollop = at => {
    commit(4);
    showHand('syltetoej', at.x, hand.rest.level, at.z, 0.18);
    const place = toGroup(at.x, at.z);
    const land = () => {
      drop.visible = false;
      const blob = hand.addDrop(place.x, place.z, 0.55);
      ctx.cue?.('jam-drop', 1);
      if (!still)
        motion.tween(
          0.24,
          part => {
            const size = blob.userData.size;
            blob.scale.set(
              size * (1.5 - 0.5 * part),
              size * (0.5 + 0.5 * part),
              size * (1.5 - 0.5 * part),
            );
          },
          { ease: outCubic },
        );
      stage.wake();
    };
    if (still) return land();
    drop.visible = true;
    drop.scale.setScalar(0.07);
    motion.tween(
      DROP_SECONDS,
      part => drop.position.set(at.x, hand.rest.level + 0.7 * (1 - part) + 0.06, at.z),
      { ease: inQuad, done: land },
    );
  };

  const chosenUi = () => {
    shelf.choose(tool);
    ctx.hint(HINTS[Math.max(0, tool)]);
    if (tool > 0 && !hand.id) {
      const at = ray.project(stack, 0, hand.rest.level, 0),
        place = space.toSet(at.x, at.y);
      pulse.show(place.x, place.y, 40);
    } else pulse.hide();
  };

  const select = index => {
    if (index === tool) return;
    pulse.hide();
    ctx.people?.baker('idle');
    tool = index;
    if (hand.id && hand.id !== IDS[index]) hand.clear();
    if (ctx.bake.topping !== 0 && ctx.bake.topping !== index) {
      hand.clear();
      ctx.set({ topping: 0 });
    }
    if (index === 0) {
      hand.clear();
      ctx.set({ topping: 0 });
      ctx.done();
      watch.remember();
      react('cheer');
    }
    ctx.cue?.('tool-pick', index / (IDS.length - 1));
    chosenUi();
    stage.wake();
  };

  const pointer = watchPointer(space.root, {
    down: event => {
      const point = { x: event.clientX, y: event.clientY };
      pulse.hide();
      ctx.people?.baker('idle');
      const hit = shelf.hit(point, SHELF_HIT);
      if (hit >= 0) {
        mode = 'shelf';
        select(hit);
        return true;
      }
      if (tool <= 0) {
        mode = null;
        return true;
      }
      const at = spot(point);
      if (!at) return true;
      mode = IDS[tool];
      last = point;
      travelled = 0;
      if (mode === 'peber' && at.inside) grind(at);
      if (mode === 'syltetoej' && at.inside) dollop(at);
      if (mode === 'honning') drawHoney(at);
      if (mode === 'salt') {
        sprinkle(at, 0);
        shake?.();
        const began = performance.now();
        shake = motion.run(() => {
          hands.salt.rotation.z = -0.5 + Math.sin((performance.now() - began) / 40) * 0.12;
          return mode === 'salt';
        });
      }
      return true;
    },
    move: event => {
      if (!mode || mode === 'shelf') return;
      const point = { x: event.clientX, y: event.clientY },
        at = spot(point);
      if (!at) return;
      if (mode === 'honning') drawHoney(at);
      else if (mode === 'salt') {
        travelled += gap(point, last);
        showHand('salt', at.x, hand.rest.level, at.z, 0.4);
        if (travelled >= SALT_EVERY) {
          travelled = 0;
          sprinkle(at, gap(point, last) / 20);
        }
      } else if (mode === 'peber' || mode === 'syltetoej')
        showHand(mode, at.x, hand.rest.level, at.z, mode === 'peber' ? HAND_HEIGHT : 0.18);
      last = point;
    },
    up: () => {
      if (mode === 'honning') runHoney();
      if (mode === 'salt') {
        shake?.();
        putAway('salt', 200);
      }
      if (mode === 'peber') putAway('peber', 500);
      if (mode === 'syltetoej') putAway('syltetoej', 400);
      mode = null;
    },
    cancel: () => {
      if (mode === 'honning') runHoney();
      for (const name of Object.keys(hands)) putAway(name, 100);
      mode = null;
    },
  });

  const watch = watchControls(ctx, ['topping'], bake => {
    tool = ctx.picked.has('topping') ? bake.topping : -1;
    chosenUi();
  });

  const onResize = () => shelf.placeTags();
  addEventListener('resize', onResize);

  shelf.choose(tool);
  ctx.hint(HINTS[0]);
  if (tool < 0) {
    const at = ray.project(carrier, shelf.spot(1).x, 0.2, SHELF.z);
    const place = space.toSet(at.x, at.y);
    pulse.show(place.x, place.y, 34);
    ctx.people?.baker('point');
  } else chosenUi();
  stage.wake();

  return () => {
    pointer.off();
    watch.off();
    removeEventListener('resize', onResize);
    clearTimeout(cheer);
    clearTimeout(hideHand);
    ctx.people?.apprentice(wornHat(), 'idle');
    ctx.people?.baker('idle');
    shake?.();
    fall.dispose();
    motion.dispose();
    pulse.dispose();
    shelf.dispose();
    drop.removeFromParent();
    drop.geometry.dispose();
    drop.material.dispose();
    stage.wake();
  };
};
