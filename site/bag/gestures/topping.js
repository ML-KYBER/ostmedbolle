import { TOPPINGS } from '../bake/options.js';
import { createRay } from './board-ray.js';
import { createCheer } from './cheer.js';
import { watchControls } from './control-watch.js';
import { createFall } from './grain-fall.js';
import { createMotion } from './motion.js';
import { pointOf, watchPointer } from './pointer-input.js';
import { createTools } from './prop-tools.js';
import { createPulse } from './pulse.js';
import { createSpace } from './space.js';
import { createFace } from './topping-face.js';
import { createPepper, createSalt } from './topping-grains.js';
import { createHoney } from './topping-honey.js';
import { createJam } from './topping-jam.js';
import { createShelf } from './topping-shelf.js';
import { createHandTools } from './topping-tools.js';

const NOTHING_CHOSEN = -1;
const NONE = 0;
const PEPPER = 1;
const CHEER_MS = 1200;
const IDS = TOPPINGS.map(topping => topping.id);
const HINTS = [
  'Tryk på det, du vil lægge på. Eller vælg ingen.',
  'Tryk på bollen for at kværne peber.',
  'Træk hen over bollen for at drysse salt.',
  'Tegn på bollen med skeen.',
  'Tryk på bollen for at lægge en klat syltetøj på.',
];

const createGestures = (shared, { peber: mill, salt: shaker }) => ({
  peber: createPepper({ ...shared, mill }),
  salt: createSalt({ ...shared, shaker }),
  honning: createHoney(shared),
  syltetoej: createJam(shared),
});

export const mount = ctx => {
  const { stage, still } = ctx;
  const { carrier } = stage;
  const space = createSpace(stage);
  const motion = createMotion(stage, still);
  const pulse = createPulse(stage, space, motion);
  const ray = createRay(stage, space);
  const face = createFace(stage, ray);
  const { hand } = face;
  const props = createTools(stage);
  const shelf = createShelf({ stage, space, ray, items: props.shelf });
  const tools = createHandTools(stage, face, props.hand, still);
  const cheer = createCheer(ctx.people, CHEER_MS);
  let chosen = ctx.picked.has('topping') ? ctx.bake.topping : NOTHING_CHOSEN;
  let held = null;
  carrier.add(...Object.values(props.hand));

  const serve = index => {
    ctx.set({ topping: index });
    ctx.done();
    watch.remember();
    cheer.now();
  };

  const commit = id => {
    if (hand.id === id) return;
    hand.begin(id);
    serve(IDS.indexOf(id));
  };

  const fall = createFall(stage, motion, face.stack, grain => {
    const { x, z } = face.onTopping(grain);
    hand.addGrain(grain.kind, x, z);
    ctx.cue('grain-land', grain.kind === 'peber' ? 0.6 : 0.3);
    stage.wake();
  });

  const gestures = createGestures({ ctx, stage, motion, face, tools, fall, commit }, props.hand);

  const invite = (spot, size) => pulse.show(spot.x, spot.y, size);

  const stopInviting = () => {
    pulse.hide();
    ctx.people?.baker('idle');
  };

  const showChosen = () => {
    shelf.choose(chosen);
    ctx.hint(HINTS[Math.max(NONE, chosen)]);
    if (chosen > NONE && !hand.id) invite(ray.spotOf(face.stack, 0, face.level, 0), 40);
    else pulse.hide();
  };

  const choose = index => {
    if (index === chosen) return;
    const { topping } = ctx.bake;
    const isReplaced = topping !== NONE && topping !== index;
    const isWiped = hand.id && hand.id !== IDS[index];
    chosen = index;
    if (index === NONE || isReplaced || isWiped) hand.clear();
    if (index === NONE) serve(NONE);
    else if (isReplaced) ctx.set({ topping: NONE });
    ctx.cue('tool-pick', index / (IDS.length - 1));
    showChosen();
    stage.wake();
  };

  const pointer = watchPointer(space.root, {
    down: event => {
      const point = pointOf(event);
      stopInviting();
      held = null;
      const item = shelf.itemAt(point);
      if (item >= 0) return void choose(item);
      const at = chosen > NONE && face.at(point);
      if (!at) return;
      held = gestures[IDS[chosen]];
      held.press(at, point);
    },
    move: event => {
      if (!held) return;
      const point = pointOf(event);
      const at = face.at(point);
      if (at) held.move(at, point);
    },
    up: () => held?.release(),
    cancel: () => {
      held?.cancel?.();
      tools.putAllAway(100);
    },
  });

  const watch = watchControls(ctx, ['topping'], bake => {
    chosen = ctx.picked.has('topping') ? bake.topping : NOTHING_CHOSEN;
    showChosen();
  });

  addEventListener('resize', shelf.placeTags);

  if (chosen === NOTHING_CHOSEN) {
    shelf.choose(chosen);
    ctx.hint(HINTS[NONE]);
    invite(shelf.spot(PEPPER), 34);
    ctx.people?.baker('point');
  } else showChosen();
  stage.wake();

  return () => {
    pointer.off();
    watch.off();
    removeEventListener('resize', shelf.placeTags);
    cheer.stop();
    ctx.people?.baker('idle');
    tools.stop();
    fall.dispose();
    motion.dispose();
    pulse.dispose();
    shelf.dispose();
    props.dispose();
    gestures.syltetoej.dispose();
    stage.wake();
  };
};
