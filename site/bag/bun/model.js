import { BUTTERS, CHEESES, CUTS, DOUGHS, MADE_ORDER, TOPPINGS } from '../bake/options.js';
import { browning, proofWindow } from '../bake/rules.js';
import { createBounce } from './bounce.js';
import { layOut } from './layout.js';
import { createParts } from './parts.js';
import { createVapour } from './vapour.js';

const RATES = { proof: 5, amount: 2.4, mm: 9, risen: 4, baked: 3, open: 5, toast: 3 };
const LAYER_RATE = 7;
const AT_ONCE = 1e6;
const CLOSE_ENOUGH = 0.0015;

const idsOf = bake => ({
  doughId: DOUGHS[bake.dough].id,
  cutId: CUTS[bake.cut].id,
  butterId: BUTTERS[bake.butter].id,
  cheeseId: CHEESES[bake.cheese].id,
  toppingId: TOPPINGS[bake.topping].id,
});

const goalFor = (bake, { cutId }, at) => ({
  proof: bake.proof,
  amount: browning(bake),
  mm: bake.thickness,
  risen: Number(at >= 1),
  baked: Number(at >= 2),
  open: Number(at >= 3 && cutId !== 'hel'),
  toast: Number(at >= 3 && cutId === 'ristet'),
});

const layerGoalFor = ({ butterId, toppingId }, at) => ({
  butter: Number(at >= 4 && butterId !== 'nej'),
  cheese: Number(at >= 5),
  topping: Number(at >= 6 && toppingId !== 'ingen'),
});

const approach = (store, target, key, rate, dt) => {
  const gap = target[key] - store[key];
  if (gap === 0) return false;
  if (Math.abs(gap) < CLOSE_ENOUGH) store[key] = target[key];
  else store[key] += gap * Math.min(1, rate * dt);
  return true;
};

export const createBun = kit => {
  const parts = createParts(kit);
  const bounce = createBounce(parts.body);
  const vapour = createVapour(parts);
  const state = {
    ids: idsOf({ dough: 0, cut: 1, butter: 0, cheese: 0, topping: 0 }),
    proofRange: proofWindow(0),
    now: { proof: 0, amount: 0, mm: 4, risen: 0, baked: 0, open: 0, toast: 0 },
    layers: { butter: 0, cheese: 0, topping: 0 },
  };
  let goal = { ...state.now };
  let layerGoal = { ...state.layers };
  let made = 'dough';
  let form = null;
  let isDirty = true;
  let clock = 0;

  const layout = () => {
    form = layOut(parts, state);
    isDirty = false;
  };

  const jump = () => {
    Object.assign(state.now, goal);
    Object.assign(state.layers, layerGoal);
    bounce.stop();
    vapour.clear();
    layout();
  };

  const show = (bake, stage, instant = false) => {
    const at = Math.max(0, MADE_ORDER.indexOf(stage));
    const ids = idsOf(bake);
    const next = goalFor(bake, ids, at);
    const hasLanded =
      stage !== made ||
      next.open !== goal.open ||
      Object.keys(ids).some(key => ids[key] !== state.ids[key]);
    if (goal.proof !== next.proof || goal.risen !== next.risen) bounce.breathe();
    if (!next.open) vapour.stopSteam();
    else if (!goal.open && !instant) vapour.startSteam(ids.cutId);
    state.ids = ids;
    state.proofRange = proofWindow(bake.dough);
    made = stage;
    goal = next;
    layerGoal = layerGoalFor(ids, at);
    isDirty = true;
    if (instant) jump();
    else if (hasLanded) bounce.bump();
  };

  const settle = (dt, still) => {
    let isBusy = isDirty;
    for (const key of Object.keys(RATES))
      isBusy = approach(state.now, goal, key, still ? AT_ONCE : RATES[key], dt) || isBusy;
    for (const key of Object.keys(layerGoal))
      isBusy = approach(state.layers, layerGoal, key, still ? AT_ONCE : LAYER_RATE, dt) || isBusy;
    if (isBusy) layout();
    return isBusy;
  };

  const step = (dt, still = false) => {
    const isBusy = settle(dt, still);
    clock += dt;
    if (still) {
      parts.body.scale.setScalar(1);
      return isBusy;
    }
    const isBouncing = bounce.step(dt, clock);
    const isSteaming = vapour.step(dt, clock, state.now, form.height);
    return isBusy || isBouncing || isSteaming;
  };

  return {
    group: parts.group,
    show,
    step,
    bump: bounce.bump,
    dispose: () => {
      for (const dome of [parts.whole, parts.bottom, parts.lid]) dome.dispose();
    },
  };
};
