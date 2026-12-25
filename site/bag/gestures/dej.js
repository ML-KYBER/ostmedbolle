import { wornHat } from '../../assets/js/kiosk/hats.js';
import { DOUGHS } from '../bake/options.js';
import { createPuffs } from '../bun/puffs.js';
import { LAYERS } from '../stage/toon-kit.js';
import { GAP, createDoughBalls } from './dough-balls.js';
import { createMotion, inQuad, outCubic } from './motion.js';
import { watchPointer } from './pointer-input.js';
import { createPulse } from './pulse.js';
import { createSpace } from './space.js';

const FLOUR = [255, 249, 238];
const SWIPE_FROM = 8;
const DROP_HEIGHT = 2.2;
const DROP_SECONDS = 0.3;
const LAND_SECONDS = 0.55;
const SLIDE_SECONDS = 0.2;
const FLICK_SECONDS = 0.15;
const TAP_SECONDS = 0.5;
const CHEER_MS = 1500;

export const mount = ctx => {
  const { stage, still } = ctx;
  void import('./haevning.js');
  const { carrier, kit } = stage,
    bun = stage.bun,
    space = createSpace(stage),
    motion = createMotion(stage, still),
    pulse = createPulse(stage, space, motion),
    balls = createDoughBalls(stage),
    flour = createPuffs(kit, FLOUR, {
      count: 10,
      lined: false,
      wisps: false,
      opacity: 0.8,
      emitFor: Infinity,
    });
  carrier.add(balls.group);
  flour.mesh.name = 'flour';
  kit.layer(flour.mesh, LAYERS.puff);
  carrier.add(flour.mesh);
  const count = DOUGHS.length;
  let mode = ctx.picked.has('dough') ? 'taken' : 'browse',
    position = ctx.bake.dough,
    index = ctx.bake.dough,
    cheer = 0,
    slide = null,
    flourStop = null,
    swiping = false,
    last = null;

  const clamp = (value, low, high) => Math.min(high, Math.max(low, value));
  const pixelsPerBall = () => GAP * 100 * stage.frame.scale;
  const showPulse = () => pulse.show(carrier.position.x * 100, -carrier.position.y * 100 - 18, 74);

  const react = pose => {
    ctx.people?.apprentice(wornHat(), pose);
    clearTimeout(cheer);
    if (pose !== 'idle') cheer = setTimeout(() => react('idle'), CHEER_MS);
  };

  const burst = () => {
    if (still) return;
    for (let i = 0; i < 8; i++) {
      const turn = (i / 8) * Math.PI * 2 + Math.random() * 0.4;
      flour.emit(Math.cos(turn) * 0.4, 0.1, Math.sin(turn) * 0.32, 0.08 + Math.random() * 0.06, {
        vx: Math.cos(turn) * 0.55,
        vz: Math.sin(turn) * 0.45,
        rise: 0.2,
        life: 0.85,
      });
    }
    flourStop?.();
    flourStop = motion.run(dt => {
      if (flour.step(dt)) return true;
      flourStop = null;
      return false;
    });
  };

  const squash = () => {
    if (still) return;
    motion.tween(
      LAND_SECONDS,
      part => {
        const time = part * LAND_SECONDS,
          wave = Math.exp(-5 * time) * Math.cos(15 * time);
        bun.scale.set(1 + 0.18 * wave, 1 - 0.26 * wave, 1 + 0.18 * wave);
      },
      { ease: part => part, done: () => bun.scale.set(1, 1, 1) },
    );
  };

  const land = () => {
    bun.position.y = 0;
    squash();
    burst();
    react('cheer');
    ctx.cue?.('dough-drop', 1);
  };

  const drop = () => {
    balls.group.visible = false;
    bun.visible = true;
    mode = 'taken';
    if (still) return land();
    bun.position.y = DROP_HEIGHT;
    motion.tween(DROP_SECONDS, part => (bun.position.y = DROP_HEIGHT * (1 - part)), {
      ease: inQuad,
      done: land,
    });
  };

  const slideTo = (target, seconds, then) => {
    slide?.();
    const from = position;
    slide = motion.tween(
      seconds,
      part => {
        position = from + (target - from) * part;
        balls.layout(position);
      },
      { ease: outCubic, done: then },
    );
  };

  const browse = () => {
    mode = 'browse';
    bun.visible = false;
    balls.group.visible = true;
    position = ctx.bake.dough;
    index = position;
    balls.layout(position);
  };

  const take = (target, chosen) => {
    pulse.hide();
    index = target;
    if (!chosen) {
      ctx.set({ dough: target });
      ctx.done();
    }
    ctx.cue?.('dough-pick', target / (count - 1));
    slideTo(target, still ? 0 : SLIDE_SECONDS, drop);
  };

  const tapped = event => {
    const at = space.toSet(event.clientX, event.clientY),
      from = carrier.position.x * 100;
    let best = index,
      near = Infinity;
    for (let i = 0; i < count; i++) {
      const gap = Math.abs(from + (i - position) * GAP * 100 - at.x);
      if (gap < near) {
        near = gap;
        best = i;
      }
    }
    return best;
  };

  const pointer = watchPointer(space.root, {
    down: () => {
      swiping = false;
      slide?.();
      last = null;
    },
    move: (event, start) => {
      const dx = event.clientX - start.x,
        dy = event.clientY - start.y;
      if (!swiping && Math.abs(dx) > SWIPE_FROM && Math.abs(dx) > Math.abs(dy) * 0.8) {
        swiping = true;
        pulse.hide();
        if (mode === 'taken') browse();
        start.from = position;
      }
      if (!swiping) return;
      const before = last;
      last = { x: event.clientX, time: event.timeStamp };
      position = clamp(start.from - dx / pixelsPerBall(), -0.3, count - 0.7);
      balls.layout(position);
      if (before && event.timeStamp > before.time)
        start.speed = ((event.clientX - before.x) / (event.timeStamp - before.time)) * 1000;
      ctx.cue?.('dough-swipe', Math.min(1, Math.abs(start.speed ?? 0) / 2500));
    },
    up: (event, start) => {
      if (swiping) {
        swiping = false;
        const push = -((start.speed ?? 0) / pixelsPerBall()) * FLICK_SECONDS;
        index = clamp(Math.round(position + push), 0, count - 1);
        slideTo(index, still ? 0 : SLIDE_SECONDS);
        return;
      }
      const near = Math.hypot(event.clientX - start.x, event.clientY - start.y) < SWIPE_FROM * 1.5;
      if (near && event.timeStamp - start.time < TAP_SECONDS * 1000 && mode === 'browse')
        take(tapped(event));
    },
    cancel: () => {
      if (!swiping) return;
      swiping = false;
      index = clamp(Math.round(position), 0, count - 1);
      slideTo(index, still ? 0 : SLIDE_SECONDS);
    },
  });

  const onChip = event => {
    if (!event.target.closest?.('.chip')) return;
    take(ctx.bake.dough, true);
  };
  ctx.panel.addEventListener('click', onChip);

  ctx.hint('Stryg for at bladre. Tryk for at tage dejen.');
  if (mode === 'browse') {
    browse();
    if (!still)
      motion.tween(0.5, part => {
        position = index + 0.22 * Math.sin(Math.PI * part);
        balls.layout(position);
      });
    showPulse();
  } else {
    balls.group.visible = false;
    balls.layout(position);
  }
  stage.wake();

  return () => {
    pointer.off();
    ctx.panel.removeEventListener('click', onChip);
    clearTimeout(cheer);
    ctx.people?.apprentice(wornHat(), 'idle');
    motion.dispose();
    pulse.dispose();
    balls.dispose();
    flour.dispose();
    bun.visible = true;
    bun.position.y = 0;
    bun.scale.set(1, 1, 1);
    stage.wake();
  };
};
