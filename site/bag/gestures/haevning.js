import { wornHat } from '../../assets/js/kiosk/hats.js';
import { RANGES, proofText } from '../bake/options.js';
import { createCloth } from './cloth.js';
import { createMotion, outCubic } from './motion.js';
import { watchPointer } from './pointer-input.js';
import { createPulse } from './pulse.js';
import { createReadout } from './readout.js';
import { createSpace, grow, inside } from './space.js';

const HOLD_SECONDS = 6;
const DAWN_END = 0.46;
const GRAB = 36;
const LINGER = 1200;
const SETTLE = 0.45;
const DROP_SECONDS = 0.42;

const progress = seconds => 1 - (1 - Math.min(1, seconds / HOLD_SECONDS)) ** 2;
const secondsFor = hours =>
  HOLD_SECONDS * (1 - Math.sqrt(Math.max(0, 1 - hours / RANGES.proof.max)));

export const mount = ctx => {
  const { stage, still } = ctx;
  void import('./ovn.js');
  const bun = stage.bun,
    space = createSpace(stage),
    motion = createMotion(stage, still),
    pulse = createPulse(stage, space, motion),
    readout = createReadout(space, 'timer'),
    cloth = createCloth(stage);
  stage.carrier.add(cloth.group);
  let holding = null,
    following = null,
    sunk = false,
    linger = 0,
    reacted = '';

  const react = pose => {
    if (pose === reacted) return;
    reacted = pose;
    ctx.people?.apprentice(wornHat(), pose);
  };

  const labelAt = () => {
    const form = bun.userData.form,
      tall = (form ? form.height : 0.6) * 100 * Math.cos(stage.carrier.rotation.x);
    return { x: stage.carrier.position.x * 100, y: -stage.carrier.position.y * 100 - tall - 52 };
  };
  const label = () => {
    const at = labelAt();
    readout.show(proofText(ctx.bake.proof), at.x, at.y);
  };

  const light = () => stage.set.dawn((DAWN_END * ctx.bake.proof) / RANGES.proof.max);

  const follow = () => {
    if (following) return;
    let quiet = 0;
    following = motion.run(dt => {
      const changed = cloth.follow(bun.userData.form);
      quiet = changed ? 0 : quiet + dt;
      if (!sunk && bun.userData.form?.wrinkle > 0.08) {
        sunk = true;
        ctx.cue?.('proof-sink', 1);
      }
      react(bun.userData.form?.wrinkle > 0.5 ? 'wince' : holding ? 'point' : 'idle');
      if (quiet > SETTLE && !holding) {
        following = null;
        return false;
      }
      return true;
    });
  };

  const begin = () => {
    pulse.hide();
    clearTimeout(linger);
    const start = secondsFor(ctx.bake.proof);
    holding = { clock: start, limit: false };
    ctx.cue?.('proof-start', ctx.bake.proof / RANGES.proof.max);
    label();
    react('point');
    follow();
    holding.stop = motion.run(dt => {
      if (!holding) return false;
      holding.clock = Math.min(HOLD_SECONDS, holding.clock + dt);
      const share = progress(holding.clock),
        hours = Math.round(share * RANGES.proof.max);
      stage.set.dawn(DAWN_END * share);
      if (hours !== ctx.bake.proof) {
        ctx.set({ proof: hours });
        ctx.cue?.('proof-tick', hours / RANGES.proof.max);
        label();
      }
      if (holding.clock >= HOLD_SECONDS && !holding.limit) {
        holding.limit = true;
        ctx.cue?.('proof-limit', 1);
      }
      return true;
    });
  };

  const end = () => {
    if (!holding) return;
    holding.stop?.();
    holding = null;
    ctx.cue?.('proof-stop', ctx.bake.proof / RANGES.proof.max);
    light();
    linger = setTimeout(() => readout.hide(), LINGER);
    follow();
  };

  const pointer = watchPointer(space.root, {
    down: event => {
      const zone = grow(stage.screenOf('bun'), GRAB);
      if (!inside(zone, { x: event.clientX, y: event.clientY })) return false;
      begin();
    },
    up: end,
    cancel: end,
  });

  const onInput = event => {
    if (event.target.dataset?.field !== 'proof' || holding) return;
    light();
    label();
    clearTimeout(linger);
    linger = setTimeout(() => readout.hide(), LINGER);
    pulse.hide();
    follow();
  };
  ctx.panel.addEventListener('input', onInput);
  const onResize = () => readout.place();
  addEventListener('resize', onResize);

  ctx.hint('Hold på klædet, så går tiden. Slip, når dejen er hævet nok.');
  const settle = setTimeout(light, still ? 0 : 950);
  cloth.follow(bun.userData.form);
  if (!still)
    motion.tween(DROP_SECONDS, part => (cloth.group.position.y = 0.8 * (1 - part)), {
      ease: outCubic,
      done: () => (cloth.group.position.y = 0),
    });
  const spot = labelAt();
  pulse.show(spot.x, spot.y + 52 + 20, 78);
  follow();
  stage.wake();

  return () => {
    holding?.stop?.();
    holding = null;
    pointer.off();
    ctx.panel.removeEventListener('input', onInput);
    removeEventListener('resize', onResize);
    clearTimeout(linger);
    clearTimeout(settle);
    ctx.people?.apprentice(wornHat(), 'idle');
    motion.dispose();
    pulse.dispose();
    readout.dispose();
    cloth.dispose();
    stage.wake();
  };
};
