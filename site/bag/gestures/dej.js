import { clamp } from '../../assets/js/core/numbers.js';
import { createCheer } from './cheer.js';
import { createLanding } from './dough-landing.js';
import { createDoughRow } from './dough-row.js';
import { createMotion } from './motion.js';
import { isTap, watchPointer } from './pointer-input.js';
import { createPulse } from './pulse.js';
import { createSpace } from './space.js';

const SWIPE_FROM = 8;
const FLICK_SECONDS = 0.15;
const CHEER_MS = 1500;

export const mount = ctx => {
  const { stage, still } = ctx;
  void import('./haevning.js');
  const { bun, carrier } = stage;
  const space = createSpace(stage);
  const motion = createMotion(stage, still);
  const pulse = createPulse(stage, space, motion);
  const row = createDoughRow(stage, motion, ctx.bake.dough);
  const cheer = createCheer(ctx.people, CHEER_MS);
  const landing = createLanding(stage, motion, () => {
    cheer.now();
    ctx.cue('dough-drop', 1);
  });
  const lastBall = row.count - 1;
  let isBrowsing = false;
  let isSwiping = false;
  let last = null;

  const browse = () => {
    isBrowsing = true;
    bun.visible = false;
    row.show(true);
    row.place(ctx.bake.dough);
  };

  const drop = () => {
    row.show(false);
    bun.visible = true;
    isBrowsing = false;
    landing.drop();
  };

  const take = index => {
    pulse.hide();
    ctx.cue('dough-pick', index / lastBall);
    row.slide(index, drop);
  };

  const pick = index => {
    pulse.hide();
    ctx.set({ dough: index });
    ctx.done();
    take(index);
  };

  const beginSwipe = start => {
    isSwiping = true;
    pulse.hide();
    if (!isBrowsing) browse();
    start.from = row.position;
    start.speed = 0;
  };

  const settle = place => {
    isSwiping = false;
    row.slide(clamp(Math.round(place), 0, lastBall));
  };

  const pointer = watchPointer(space.root, {
    down: () => {
      isSwiping = false;
      row.stop();
      last = null;
    },
    move: (event, start) => {
      const dx = event.clientX - start.x;
      const dy = event.clientY - start.y;
      const isSideways = Math.abs(dx) > SWIPE_FROM && Math.abs(dx) > Math.abs(dy) * 0.8;
      if (!isSwiping && isSideways) beginSwipe(start);
      if (!isSwiping) return;
      const before = last;
      last = { x: event.clientX, time: event.timeStamp };
      row.place(clamp(start.from - dx / row.pixelsPerBall(), -0.3, lastBall + 0.3));
      if (before && last.time > before.time)
        start.speed = ((last.x - before.x) / (last.time - before.time)) * 1000;
      ctx.cue('dough-swipe', Math.min(1, Math.abs(start.speed) / 2500));
    },
    up: (event, start) => {
      if (isSwiping) settle(row.position - (start.speed / row.pixelsPerBall()) * FLICK_SECONDS);
      else if (isBrowsing && isTap(event, start))
        pick(row.nearest(space.toSet(event.clientX, event.clientY).x));
    },
    cancel: () => {
      if (isSwiping) settle(row.position);
    },
  });

  const onChip = event => {
    if (event.target.closest('.chip')) take(ctx.bake.dough);
  };
  ctx.panel.addEventListener('click', onChip);

  ctx.hint('Stryg for at bladre. Tryk for at tage dejen.');
  if (ctx.picked.has('dough')) {
    row.show(false);
    row.place(row.position);
  } else {
    browse();
    if (!still) row.nod();
    pulse.show(carrier.position.x * 100, -carrier.position.y * 100 - 18, 74);
  }
  stage.wake();

  return () => {
    pointer.off();
    ctx.panel.removeEventListener('click', onChip);
    cheer.stop();
    motion.dispose();
    pulse.dispose();
    row.dispose();
    landing.dispose();
    bun.visible = true;
    stage.wake();
  };
};
