import { easeOut } from '../../assets/js/core/easing.js';
import { CHEESES } from '../bake/options.js';
import { createRay } from './board-ray.js';
import { createCheer } from './cheer.js';
import { watchControls } from './control-watch.js';
import { createMotion } from './motion.js';
import { createChoice } from './cheese-choice.js';
import { createSlab } from './cheese-slab.js';
import { createSlicerHand } from './cheese-slicer.js';
import { isTap, pointOf, watchPointer } from './pointer-input.js';
import { createPulse } from './pulse.js';
import { flySlice } from './slice-flight.js';
import { createSpace } from './space.js';

const THICK_BUTTER = 2;
const TAKE_SECONDS = 0.28;
const CHEER_MS = 1200;

const HINTS = {
  choose: 'Stryg for at bladre. Tryk for at tage osten.',
  slice: 'Sæt skæreren på linealen. Træk den op gennem osten.',
};

export const mount = ctx => {
  const { stage, still } = ctx;
  import('./topping.js').catch(() => null);
  const space = createSpace(stage);
  const motion = createMotion(stage, still);
  const pulse = createPulse(stage, space, motion);
  const ray = createRay(stage, space);
  const tools = { ctx, stage, space, ray, motion };
  const choice = createChoice(tools);
  const slicer = createSlicerHand(tools);
  const slab = createSlab(stage);
  const cheer = createCheer(ctx.people, CHEER_MS);
  let isChoosing = true;
  let isBusy = false;
  let isBringing = false;
  let taken = ctx.bake.cheese;
  let grip = null;

  const invite = () => {
    const spot = isChoosing ? choice.spot() : slicer.spot();
    pulse.show(spot.x, spot.y, 34);
    ctx.people?.baker('point');
  };

  const stopInviting = () => {
    pulse.hide();
    ctx.people?.baker('idle');
  };

  const beginSlicing = () => {
    isChoosing = false;
    choice.close();
    slab.place(CHEESES[taken].id);
    slicer.ready();
    ctx.hint(HINTS.slice);
  };

  const sliceAtOnce = () => {
    beginSlicing();
    slicer.show(true);
    choice.remove();
    invite();
  };

  const bringSlab = () => {
    const from = choice.xOf(taken);
    isBringing = true;
    beginSlicing();
    slicer.show(false);
    choice.lift(taken);
    motion.tween(
      TAKE_SECONDS,
      part => {
        choice.shrink(1 - part);
        slab.growFrom(from, part);
      },
      {
        ease: easeOut,
        done: () => {
          isBringing = false;
          choice.remove();
          slicer.show(true);
          slab.settle();
          invite();
        },
      },
    );
  };

  const beginChoosing = () => {
    isChoosing = true;
    slab.remove();
    slicer.show(false);
    slicer.hideLabel();
    choice.open(taken);
    ctx.hint(HINTS.choose);
    invite();
  };

  const take = index => {
    pulse.hide();
    taken = index;
    choice.focusOn(index);
    slicer.setTo(ctx.bake.thickness);
    ctx.cue('cheese-take', index / (CHEESES.length - 1));
    if (still) sliceAtOnce();
    else bringSlab();
  };

  const land = () => {
    if (ctx.picked.has('cheese')) stage.show(ctx.bake, 'buttered', { instant: true });
    ctx.set({ cheese: taken, thickness: slicer.mm });
    ctx.done();
    cheer.now();
    ctx.cue('slice-land', slicer.share());
    isBusy = false;
  };

  const cutOff = () => {
    isBusy = true;
    stopInviting();
    ctx.cue('slice-cut', slicer.share());
    slicer.springBack();
    if (still) return land();
    flySlice({
      stage,
      motion,
      cheese: CHEESES[taken].id,
      mm: slicer.mm,
      isOnButter: ctx.bake.butter === THICK_BUTTER,
      done: land,
    });
  };

  const holdSlab = () => ({
    up: (event, start) => {
      if (isTap(event, start)) beginChoosing();
    },
  });

  const grab = point => {
    if (isChoosing) return choice.hold({ onTake: take, onMiss: invite });
    return slicer.isAt(point) ? slicer.hold(point, cutOff) : holdSlab();
  };

  const pointer = watchPointer(space.root, {
    down: event => {
      if (isBusy || isBringing) return false;
      stopInviting();
      grip = grab(pointOf(event));
    },
    move: (event, start) => grip.move?.(event, start),
    up: (event, start) => grip.up(event, start),
    cancel: () => grip.cancel?.(),
  });

  const watch = watchControls(ctx, ['cheese', 'thickness'], bake => {
    if (isBusy) return;
    slicer.setTo(bake.thickness);
    if (ctx.picked.has('cheese')) {
      const isOther = bake.cheese !== taken;
      taken = bake.cheese;
      choice.focusOn(taken);
      if (isChoosing) sliceAtOnce();
      else if (isOther) slab.place(CHEESES[taken].id);
    }
    if (!isChoosing) slicer.refresh();
    stage.wake();
  });

  if (ctx.picked.has('cheese')) sliceAtOnce();
  else {
    stage.show(ctx.bake, 'buttered', { instant: true });
    beginChoosing();
  }
  stage.wake();

  return () => {
    pointer.off();
    watch.off();
    cheer.stop();
    ctx.people?.baker('idle');
    motion.dispose();
    pulse.dispose();
    choice.dispose();
    slicer.dispose();
    slab.remove();
    stage.wake();
  };
};
