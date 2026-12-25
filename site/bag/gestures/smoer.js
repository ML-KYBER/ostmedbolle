import { createRay } from './board-ray.js';
import { KNIFE_REST, createButterKnife } from './butter-knife-hand.js';
import { createPour } from './butter-pour.js';
import { createButterStroke } from './butter-stroke.js';
import { createCheer } from './cheer.js';
import { watchControls } from './control-watch.js';
import { createMotion } from './motion.js';
import { TAP_PX, gap, isQuick, pointOf, watchPointer } from './pointer-input.js';
import { createPulse } from './pulse.js';
import { createSpace } from './space.js';

const NONE = 0;
const THIN = 1;
const THICK = 2;
const MELTED = 3;
const POT_GRAB = 38;
const CHEER_MS = 1200;
const SPREAD_CUE_EVERY = 60;

const strokesFor = (butter, paint) => {
  const isThin = paint.strokes >= 1 && paint.strokes < paint.thickAt;
  if (butter === THIN) return isThin ? paint.strokes : 1;
  if (butter === THICK) return Math.max(paint.thickAt, paint.strokes);
  return 0;
};

export const mount = ctx => {
  const { stage, still } = ctx;
  import('./ost.js').catch(() => null);
  const { carrier } = stage;
  const { butter } = stage.bun.userData.parts;
  const { paint, frame } = butter.userData.hand;
  const space = createSpace(stage);
  const motion = createMotion(stage, still);
  const pulse = createPulse(stage, space, motion);
  const ray = createRay(stage, space);
  const knife = createButterKnife({ stage, motion, ray, frame });
  const pour = createPour({ stage, motion, ray, frame });
  const stroke = createButterStroke({ stage, ray, butter });
  const cheer = createCheer(ctx.people, CHEER_MS);
  carrier.add(knife.group, pour.group, pour.stream);
  let strokes = strokesFor(ctx.bake.butter, paint);
  let held = null;
  let last = null;
  let cueAt = 0;

  const invite = () => {
    const { x, y, z } = KNIFE_REST;
    const spot = ray.spotOf(carrier, x + 0.2, y, z - 0.1);
    pulse.show(spot.x, spot.y, 30);
    ctx.people?.baker('point');
  };

  const stopInviting = () => {
    pulse.hide();
    ctx.people?.baker('idle');
  };

  const commit = value => {
    ctx.set({ butter: value });
    ctx.done();
    watch.remember();
    cheer.now();
  };

  const takeKnife = point => {
    held = 'knife';
    stopInviting();
    knife.grab(point, () => last);
    ctx.cue('knife-up', 1);
    stroke.begin();
    stroke.paintTo(point);
  };

  const finishStroke = isKept => {
    if (!paint.live) return;
    if (isKept && stroke.isLongEnough()) {
      strokes += 1;
      paint.keep(strokes);
      commit(strokes >= paint.thickAt ? THICK : THIN);
      ctx.cue('stroke-done', Math.min(1, strokes / paint.thickAt));
    } else {
      paint.undo();
      ctx.cue('stroke-lost', 0);
    }
    stage.wake();
  };

  const putKnifeBack = isKept => {
    finishStroke(isKept);
    ctx.cue('knife-down', 0);
    knife.putBack();
  };

  const pourMelted = () => {
    stopInviting();
    ctx.cue('pot-lift', 1);
    pour.start(() => {
      paint.clear();
      strokes = 0;
      commit(MELTED);
      ctx.cue('pot-pour', 1);
    });
  };

  const spread = (event, point) => {
    const before = last;
    last = point;
    knife.hold(point);
    for (const passed of event.getCoalescedEvents?.() ?? []) stroke.paintTo(pointOf(passed));
    stroke.paintTo(point);
    if (event.timeStamp <= cueAt + SPREAD_CUE_EVERY) return;
    const speed = gap(point, before) / Math.max(1, event.timeStamp - cueAt);
    cueAt = event.timeStamp;
    ctx.cue('spread', Math.min(1, speed / 2));
  };

  const pointer = watchPointer(space.root, {
    down: event => {
      if (pour.isPouring) return false;
      const point = pointOf(event);
      last = point;
      if (gap(point, pour.onScreen()) <= POT_GRAB) {
        held = 'pot';
        pulse.hide();
      } else takeKnife(point);
    },
    move: (event, start) => {
      const point = pointOf(event);
      if (held === 'knife') spread(event, point);
      else if (gap(point, start) > TAP_PX) takeKnife(point);
    },
    up: (event, start) => {
      if (held === 'knife') putKnifeBack(true);
      else if (gap(pointOf(event), start) <= TAP_PX && isQuick(event, start)) pourMelted();
    },
    cancel: () => {
      if (held === 'knife') putKnifeBack(false);
    },
  });

  const watch = watchControls(ctx, ['butter'], bake => {
    paint.clear();
    strokes = strokesFor(bake.butter, paint);
    if (bake.butter === MELTED) ctx.cue('butter-set', 1);
    if (bake.butter === NONE) ctx.cue('butter-wipe', 1);
    stage.wake();
  });

  ctx.hint('Stryg smør på med kniven, eller tryk på gryden.');
  if (!ctx.picked.has('butter')) invite();
  stage.wake();

  return () => {
    pointer.off();
    watch.off();
    if (paint.live) paint.undo();
    cheer.stop();
    ctx.people?.baker('idle');
    motion.dispose();
    pulse.dispose();
    knife.dispose();
    pour.dispose();
    stage.wake();
  };
};
