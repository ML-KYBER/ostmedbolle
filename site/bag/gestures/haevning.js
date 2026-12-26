import { easeOut } from '../../assets/js/core/easing.js';
import { RANGES, proofText } from '../bake/options.js';
import { UNIT } from '../stage/set-plan.js';
import { createCloth } from './cloth.js';
import { createMotion } from './motion.js';
import { pointOf, watchPointer } from './pointer-input.js';
import { createPulse } from './pulse.js';
import { createReadout } from './readout.js';
import { createSpace, grow, inside } from './space.js';

const HOLD_SECONDS = 6;
const LONGEST = RANGES.proof.max;
const DAWN_END = 0.46;
const DAWN_DELAY = 950;
const GRAB = 36;
const LINGER = 1200;
const SETTLE = 0.45;
const DROP_SECONDS = 0.42;
const DROP_HEIGHT = 0.8;

const progress = seconds => 1 - (1 - Math.min(1, seconds / HOLD_SECONDS)) ** 2;

const secondsFor = hours => HOLD_SECONDS * (1 - Math.sqrt(Math.max(0, 1 - hours / LONGEST)));

const poseFor = (form, isHolding) => {
  if (form.wrinkle > 0.5) return 'wince';
  return isHolding ? 'point' : 'idle';
};

export const mount = ctx => {
  const { stage, still } = ctx;
  void import('./ovn.js');
  const { bun, carrier } = stage;
  const space = createSpace(stage);
  const motion = createMotion(stage, still);
  const pulse = createPulse(stage, space, motion);
  const readout = createReadout(space, 'timer');
  const cloth = createCloth(stage);
  carrier.add(cloth.group);
  let holding = null;
  let isFollowing = false;
  let hasSunk = false;
  let linger = 0;
  let shownPose = '';

  const share = () => ctx.bake.proof / LONGEST;

  const pose = name => {
    if (name === shownPose) return;
    shownPose = name;
    ctx.people?.apprentice(name);
  };

  const topOfCloth = () => {
    const tall = bun.userData.form.height * UNIT * Math.cos(carrier.rotation.x);
    return { x: carrier.position.x * UNIT, y: -carrier.position.y * UNIT - tall };
  };

  const label = () => {
    const { x, y } = topOfCloth();
    readout.show(proofText(ctx.bake.proof), x, y - 52);
  };

  const hideLabelLater = () => {
    clearTimeout(linger);
    linger = setTimeout(readout.hide, LINGER);
  };

  const light = () => stage.set.dawn((DAWN_END * ctx.bake.proof) / LONGEST);

  const follow = () => {
    if (isFollowing) return;
    isFollowing = true;
    let quiet = 0;
    motion.run(dt => {
      const { form } = bun.userData;
      quiet = cloth.follow(form) ? 0 : quiet + dt;
      if (!hasSunk && form.wrinkle > 0.08) {
        hasSunk = true;
        ctx.cue('proof-sink', 1);
      }
      pose(poseFor(form, holding));
      isFollowing = Boolean(holding) || quiet <= SETTLE;
      return isFollowing;
    });
  };

  const passTime = dt => {
    holding.clock = Math.min(HOLD_SECONDS, holding.clock + dt);
    const passed = progress(holding.clock);
    const hours = Math.round(passed * LONGEST);
    stage.set.dawn(DAWN_END * passed);
    if (hours !== ctx.bake.proof) {
      ctx.set({ proof: hours });
      ctx.cue('proof-tick', share());
      label();
    }
    if (holding.clock >= HOLD_SECONDS && !holding.isAtLimit) {
      holding.isAtLimit = true;
      ctx.cue('proof-limit', 1);
    }
  };

  const begin = () => {
    pulse.hide();
    clearTimeout(linger);
    holding = { clock: secondsFor(ctx.bake.proof), isAtLimit: false };
    ctx.cue('proof-start', share());
    label();
    pose('point');
    follow();
    holding.stop = motion.run(passTime);
  };

  const end = () => {
    if (!holding) return;
    holding.stop();
    holding = null;
    ctx.cue('proof-stop', share());
    light();
    hideLabelLater();
    follow();
  };

  const pointer = watchPointer(space.root, {
    down: event => {
      if (!inside(grow(stage.screenOf('bun'), GRAB), pointOf(event))) return false;
      begin();
    },
    up: end,
    cancel: end,
  });

  const onInput = event => {
    if (event.target.dataset.field !== 'proof' || holding) return;
    light();
    label();
    hideLabelLater();
    pulse.hide();
    follow();
  };
  ctx.panel.addEventListener('input', onInput);
  addEventListener('resize', readout.place);

  ctx.hint('Hold på klædet, så går tiden. Slip, når dejen er hævet nok.');
  const dawnTimer = setTimeout(light, still ? 0 : DAWN_DELAY);
  cloth.follow(bun.userData.form);
  if (!still)
    motion.tween(DROP_SECONDS, part => (cloth.group.position.y = DROP_HEIGHT * (1 - part)), {
      ease: easeOut,
    });
  const top = topOfCloth();
  pulse.show(top.x, top.y + 20, 78);
  follow();
  stage.wake();

  return () => {
    holding = null;
    pointer.off();
    ctx.panel.removeEventListener('input', onInput);
    removeEventListener('resize', readout.place);
    clearTimeout(linger);
    clearTimeout(dawnTimer);
    ctx.people?.apprentice('idle');
    motion.dispose();
    pulse.dispose();
    readout.dispose();
    cloth.dispose();
    stage.wake();
  };
};
