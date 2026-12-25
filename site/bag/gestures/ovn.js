import { RANGES } from '../bake/options.js';
import { DIAL } from '../stage/set-plan.js';
import { watchControls } from './control-watch.js';
import { createMotion } from './motion.js';
import { createOvenClock } from './oven-clock.js';
import { createDial } from './oven-dial.js';
import { grabTray } from './oven-grab.js';
import { GLASS_AT, createOvenLabels } from './oven-labels.js';
import { TRAY_DEPTH, createTravel } from './oven-travel.js';
import { pointOf, watchPointer } from './pointer-input.js';
import { createPulse } from './pulse.js';
import { createSpace, grow, inside } from './space.js';

const HINTS = {
  first: 'Drej på knappen. Skub så bakken op i ovnen.',
  ready: 'Hold på ruden. Slip, når bollen er klar.',
  again: 'Skub bakken ind igen for at bage mere.',
};

export const mount = ctx => {
  const { stage, still } = ctx;
  void import('./skaering.js');
  const space = createSpace(stage);
  const motion = createMotion(stage, still);
  const travel = createTravel(stage, space, motion, (name, amount) => ctx.cue(name, amount));
  const pulses = {
    dial: createPulse(stage, space, motion),
    tray: createPulse(stage, space, motion),
    glass: createPulse(stage, space, motion),
  };
  const labels = createOvenLabels(space);
  const dial = createDial(space);
  let isBaked = ctx.picked.has('minutes');
  let hasTried = false;
  let grip = null;

  const showRaw = () => stage.show(ctx.bake, 'proofed', { instant: true });

  const set = patch => {
    ctx.set(patch);
    watch.remember();
  };

  const clock = createOvenClock({ ctx, motion, labels, set });

  const slideIn = (isByHand, then) => {
    if (travel.place === 'in') return then?.();
    travel.depart();
    pulses.tray.hide();
    if (!isBaked && isByHand) set({ minutes: RANGES.minutes.min });
    isBaked = true;
    travel.enter(() => {
      ctx.hint(HINTS.ready);
      if (!hasTried) pulses.glass.show(GLASS_AT.x, GLASS_AT.y, 76);
      then?.();
    });
  };

  const watch = watchControls(ctx, ['temp', 'minutes'], (bake, changed) => {
    if (changed.includes('minutes')) {
      isBaked = true;
      hasTried = true;
      slideIn(false);
      clock.show();
    } else if (!isBaked) showRaw();
    labels.heat(bake.temp);
    pulses.tray.hide();
    pulses.glass.hide();
    if (changed.includes('temp')) pulses.dial.hide();
  });

  const turnDial = point => {
    const turned = dial.turnTo(point);
    if (!turned || turned.temp === ctx.bake.temp) return;
    set({ temp: turned.temp });
    if (!isBaked) showRaw();
    labels.heat(turned.temp);
    ctx.cue('dial-turn', turned.share);
  };

  const takeOut = () => {
    clock.stop();
    ctx.done();
    travel.leave(() => ctx.hint(HINTS.again));
    labels.letGo();
  };

  const holdDial = point => {
    pulses.dial.hide();
    dial.startFrom(ctx.bake.temp);
    labels.heat(ctx.bake.temp);
    turnDial(point);
    return { move: event => turnDial(space.toSet(event.clientX, event.clientY)) };
  };

  const holdGlass = () => {
    pulses.glass.hide();
    hasTried = true;
    clock.start();
    return { release: takeOut };
  };

  const holdTray = event => {
    let hasSlid = false;
    travel.halt();
    pulses.tray.hide();
    const onHold = () => {
      hasSlid = true;
      slideIn(true, () => {
        if (grip === mine) grip = holdGlass();
      });
    };
    const drag = grabTray(event, { travel, space, stage, onHold });
    const mine = {
      move: next => {
        if (!hasSlid) drag.move(next);
      },
      release: isCancelled => {
        drag.release();
        if (hasSlid) return;
        if (!isCancelled && drag.isPushedIn()) slideIn(true);
        else travel.slideBack();
      },
      dispose: drag.release,
    };
    return mine;
  };

  const grab = event => {
    const at = space.toSet(event.clientX, event.clientY);
    if (dial.isAt(at)) return holdDial(at);
    if (travel.place === 'out') return holdTray(event);
    const isOnGlass =
      travel.place === 'in' && inside(grow(stage.screenOf('oven'), 16), pointOf(event));
    return isOnGlass ? holdGlass() : null;
  };

  const release = isCancelled => {
    grip.release?.(isCancelled);
    grip = null;
  };

  const pointer = watchPointer(space.root, {
    down: event => {
      grip = grab(event);
      return grip !== null;
    },
    move: event => grip.move?.(event),
    up: () => release(false),
    cancel: () => release(true),
  });

  ctx.hint(isBaked ? HINTS.again : HINTS.first);
  travel.sitOut();
  if (isBaked) labels.heat(ctx.bake.temp);
  else {
    showRaw();
    pulses.dial.show(DIAL.x, DIAL.y, 42);
    pulses.tray.show(576, 440 + TRAY_DEPTH * 100, 78);
  }
  stage.wake();

  return () => {
    grip?.dispose?.();
    pointer.off();
    watch.off();
    motion.dispose();
    for (const pulse of Object.values(pulses)) pulse.dispose();
    labels.dispose();
    travel.dispose();
    stage.wake();
  };
};
