import { wornHat } from '../../assets/js/kiosk/hats.js';
import { createRay, gap } from './board-ray.js';
import { watchControls } from './control-watch.js';
import { createMotion, outCubic, smooth } from './motion.js';
import { watchPointer } from './pointer-input.js';
import { createPulse } from './pulse.js';
import { createKnife } from './prop-knife.js';
import { createPot } from './prop-pot.js';
import { createSpace } from './space.js';

const KNIFE_REST = { x: 0.5, z: 1.12 };
const POT_REST = { x: -0.98, z: 1.1 };
const HOLD_HEIGHT = 0.1;
const MIN_STROKE = 0.8;
const POT_HIT = 38;
const TAP_PX = 12;
const TAP_MS = 500;
const GRAB_SECONDS = 0.09;
const RETURN_SECONDS = 0.3;
const POUR_OVER = { x: -0.1, y: 0.62, z: -0.28 };
const POUR_TILT = -1.05;
const CHEER_MS = 1200;

export const mount = ctx => {
  const { stage, still } = ctx;
  import('./ost.js').catch(() => null);
  const { carrier, bun } = stage,
    space = createSpace(stage),
    motion = createMotion(stage, still),
    pulse = createPulse(stage, space, motion),
    ray = createRay(stage),
    hand = bun.userData.parts.butter.userData.hand,
    paint = hand.paint,
    butterGroup = bun.userData.parts.butter,
    knife = createKnife(stage),
    pot = createPot(stage);
  carrier.add(knife.group, pot.group, pot.stream);
  knife.group.position.set(KNIFE_REST.x, 0.05, KNIFE_REST.z);
  pot.group.position.set(POT_REST.x, 0, POT_REST.z);

  const derive = bake => {
    if (bake.butter === 1)
      return paint.strokes >= 1 && paint.strokes < paint.thickAt ? paint.strokes : 1;
    if (bake.butter === 2) return Math.max(paint.thickAt, paint.strokes);
    return 0;
  };

  let strokes = derive(ctx.bake),
    mode = null,
    busy = false,
    last = null,
    inside = null,
    cheer = 0,
    grabbed = 0,
    from = null,
    cueAt = 0,
    stopReturn = null;

  const react = pose => {
    ctx.people?.apprentice(wornHat(), pose);
    clearTimeout(cheer);
    if (pose !== 'idle') cheer = setTimeout(() => react('idle'), CHEER_MS);
  };

  const potScreen = () => ray.project(carrier, pot.group.position.x, 0.12, pot.group.position.z);
  const knifeScreen = () => ray.project(carrier, KNIFE_REST.x + 0.2, 0.05, KNIFE_REST.z - 0.1);

  const showPulse = () => {
    const at = knifeScreen(),
      spot = space.toSet(at.x, at.y);
    pulse.show(spot.x, spot.y, 30);
    ctx.people?.baker('point');
  };

  const holdAt = point => {
    const world = ray.onPlane(carrier, hand.frame.y + HOLD_HEIGHT, point.x, point.y);
    if (!world) return;
    const part = grabbed >= 1 || still ? 1 : outCubic(Math.min(1, grabbed));
    if (part >= 1) knife.group.position.copy(world);
    else knife.group.position.lerpVectors(from, world, part);
    stage.wake();
  };

  const grab = point => {
    stopReturn?.();
    pulse.hide();
    ctx.people?.baker('idle');
    from = knife.group.position.clone();
    grabbed = still ? 1 : 0;
    mode = 'knife';
    holdAt(point);
    if (!still)
      motion.run(dt => {
        grabbed += dt / GRAB_SECONDS;
        if (mode !== 'knife' || grabbed >= 1) {
          grabbed = 1;
          return false;
        }
        holdAt(last ?? point);
        return true;
      });
    ctx.cue?.('knife-up', 1);
  };

  const sendBack = () => {
    const begin = knife.group.position.clone();
    const end = { x: KNIFE_REST.x, y: 0.05, z: KNIFE_REST.z };
    stopReturn = motion.tween(
      RETURN_SECONDS,
      part => {
        knife.group.position.set(
          begin.x + (end.x - begin.x) * part,
          begin.y + (end.y - begin.y) * part,
          begin.z + (end.z - begin.z) * part,
        );
      },
      { ease: smooth },
    );
  };

  const facePoint = point => {
    const local = ray.onPlane(butterGroup, hand.frame.y, point.x, point.y);
    if (!local) return null;
    return [local.x / hand.frame.radius, local.z / hand.frame.radius];
  };

  const beginStroke = () => {
    if (paint.live) return;
    inside = null;
    paint.begin();
  };

  const paintTo = point => {
    if (!paint.live || hand.frame.whole) return;
    const at = facePoint(point);
    if (!at) return;
    if (Math.hypot(at[0], at[1]) > 0.98) {
      inside = null;
      return;
    }
    paint.segment(inside ?? at, at);
    inside = at;
    stage.wake();
  };

  const commit = () => {
    strokes += 1;
    paint.finish(true, strokes);
    const value = strokes >= paint.thickAt ? 2 : 1;
    ctx.set({ butter: value });
    ctx.done();
    watch.remember();
    react('cheer');
    ctx.cue?.('stroke-done', Math.min(1, strokes / paint.thickAt));
  };

  const endStroke = keep => {
    if (!paint.live) return;
    const long = paint.length >= MIN_STROKE || hand.frame.whole;
    if (keep && long) commit();
    else {
      paint.finish(false);
      ctx.cue?.('stroke-lost', 0);
    }
    stage.wake();
  };

  const leave = keep => {
    if (mode === 'knife') {
      endStroke(keep);
      ctx.cue?.('knife-down', 0);
      sendBack();
    }
    mode = null;
    last = null;
  };

  const pour = () => {
    busy = true;
    mode = null;
    pulse.hide();
    ctx.people?.baker('idle');
    ctx.cue?.('pot-lift', 1);
    const start = pot.group.position.clone();
    const settle = () => {
      paint.clear();
      strokes = 0;
      ctx.set({ butter: 3 });
      ctx.done();
      watch.remember();
      react('cheer');
      ctx.cue?.('pot-pour', 1);
    };
    if (still) {
      settle();
      busy = false;
      return;
    }
    motion.tween(
      0.38,
      part => {
        pot.group.position.set(
          start.x + (POUR_OVER.x - start.x) * part,
          POUR_OVER.y * part,
          start.z + (POUR_OVER.z - start.z) * part,
        );
        pot.body.rotation.z = POUR_TILT * part;
      },
      {
        ease: smooth,
        done: () => {
          settle();
          const spoutX = POUR_OVER.x - pot.radius * 1.1,
            top = POUR_OVER.y + pot.height * 0.55,
            low = hand.frame.y + 0.02;
          pot.stream.position.set(spoutX, (top + low) / 2, POUR_OVER.z);
          pot.stream.scale.set(1, top - low, 1);
          pot.stream.visible = true;
          motion.tween(
            0.7,
            part => {
              pot.stream.scale.x = pot.stream.scale.z = Math.max(
                0.05,
                1 - Math.max(0, part - 0.6) * 2.4,
              );
            },
            {
              ease: part => part,
              done: () => {
                pot.stream.visible = false;
                motion.tween(
                  0.36,
                  part => {
                    pot.group.position.set(
                      POUR_OVER.x + (POT_REST.x - POUR_OVER.x) * part,
                      POUR_OVER.y * (1 - part),
                      POUR_OVER.z + (POT_REST.z - POUR_OVER.z) * part,
                    );
                    pot.body.rotation.z = POUR_TILT * (1 - part);
                  },
                  {
                    ease: smooth,
                    done: () => {
                      busy = false;
                    },
                  },
                );
              },
            },
          );
        },
      },
    );
  };

  const pointer = watchPointer(space.root, {
    down: event => {
      if (busy) return false;
      const point = { x: event.clientX, y: event.clientY };
      last = point;
      const home = potScreen();
      if (gap(point, home) <= POT_HIT) {
        mode = 'pot';
        pulse.hide();
        return true;
      }
      grab(point);
      beginStroke();
      paintTo(point);
      return true;
    },
    move: (event, start) => {
      const point = { x: event.clientX, y: event.clientY };
      if (mode === 'pot') {
        if (gap(point, start) > TAP_PX) {
          mode = null;
          grab(point);
          beginStroke();
          paintTo(point);
        }
        return;
      }
      if (mode !== 'knife') return;
      const before = last;
      last = point;
      holdAt(point);
      for (const item of event.getCoalescedEvents?.() ?? [])
        paintTo({ x: item.clientX, y: item.clientY });
      paintTo(point);
      if (before && event.timeStamp > cueAt + 60) {
        const speed = gap(point, before) / Math.max(1, event.timeStamp - cueAt);
        cueAt = event.timeStamp;
        ctx.cue?.('spread', Math.min(1, speed / 2));
      }
    },
    up: (event, start) => {
      if (mode === 'pot') {
        mode = null;
        if (
          gap({ x: event.clientX, y: event.clientY }, start) <= TAP_PX &&
          event.timeStamp - start.time < TAP_MS
        )
          pour();
        return;
      }
      leave(true);
    },
    cancel: () => {
      if (mode === 'pot') mode = null;
      else leave(false);
    },
  });

  const watch = watchControls(ctx, ['butter'], bake => {
    paint.clear();
    strokes = derive(bake);
    if (bake.butter === 3) ctx.cue?.('butter-set', 1);
    if (bake.butter === 0) ctx.cue?.('butter-wipe', 1);
    stage.wake();
  });

  ctx.hint('Stryg smør på med kniven, eller tryk på gryden.');
  if (!ctx.picked.has('butter')) showPulse();
  stage.wake();

  return () => {
    pointer.off();
    watch.off();
    if (paint.live) paint.finish(false);
    clearTimeout(cheer);
    ctx.people?.apprentice(wornHat(), 'idle');
    ctx.people?.baker('idle');
    motion.dispose();
    pulse.dispose();
    knife.dispose();
    pot.dispose();
    stage.wake();
  };
};
