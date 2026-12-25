import { viewTweak } from '../stage/views.js';
import { createRay } from './board-ray.js';
import { createKnifeHand } from './bread-knife-hand.js';
import { watchControls } from './control-watch.js';
import { createMotion } from './motion.js';
import { createPanButton } from './pan-button.js';
import { isTap, pointOf, watchPointer } from './pointer-input.js';
import { createSpace } from './space.js';
import { createToastSteam } from './toast-steam.js';

const WHOLE = 0;
const HALVED = 1;
const TOASTED = 2;
const CUT_SHARE = 1.5;
const LEAST_STEP = 0.004;
const ZOOM_DELAY = 800;
const ZOOM_SECONDS = 800;

export const mount = ctx => {
  const { stage, still } = ctx;
  void import('./smoer.js');
  const { bun, carrier } = stage;
  const space = createSpace(stage);
  const motion = createMotion(stage, still);
  const ray = createRay(stage, space);
  const knife = createKnifeHand(stage, motion);
  const pan = createPanButton(stage, space, motion);
  const steam = createToastSteam(stage, motion);
  carrier.add(knife.group);
  let stroke = null;
  let settleTimer = 0;

  const watch = watchControls(ctx, ['cut'], bake => pan.invite(bake.cut !== WHOLE));

  const commit = cut => {
    ctx.set({ cut });
    ctx.done();
    watch.remember();
  };

  const cutThrough = speed => {
    stroke.hasCut = true;
    commit(ctx.bake.cut === TOASTED ? TOASTED : HALVED);
    ctx.cue('knife-cut', Math.min(1, speed));
    pan.invite(true);
  };

  const toggleToast = () => {
    const isToasted = ctx.bake.cut !== TOASTED;
    commit(isToasted ? TOASTED : HALVED);
    ctx.cue(isToasted ? 'toast-on' : 'toast-off', 1);
    pan.use();
    if (isToasted) steam.rise();
  };

  const draw = to => {
    const { radius } = bun.userData.form;
    const from = stroke.last;
    const dx = to.x - from.x;
    const dz = to.z - from.z;
    const step = Math.hypot(dx, dz);
    if (step <= LEAST_STEP) return;
    if (Math.hypot((to.x + from.x) / 2, (to.z + from.z) / 2) < radius * 1.02) stroke.across += step;
    stroke.last = to;
    knife.draw(to, dx, dz);
    if (!stroke.hasCut && stroke.across >= radius * CUT_SHARE) cutThrough(step * 8);
    ctx.cue('knife-draw', Math.min(1, step * 12));
  };

  const follow = event => {
    const at = ray.onPlane(carrier, knife.height, event.clientX, event.clientY);
    if (!at) return;
    if (stroke.last) {
      draw(at);
      knife.hold(at);
    } else {
      stroke.last = at;
      knife.start(at);
    }
  };

  const pointer = watchPointer(space.root, {
    down: event => {
      if (pan.isAt(pointOf(event))) return;
      stroke = { last: null, across: 0, hasCut: false };
      knife.take();
      follow(event);
    },
    move: event => {
      if (stroke) follow(event);
    },
    up: (event, start) => {
      if (stroke) knife.bringBack();
      else if (isTap(event, start)) toggleToast();
      stroke = null;
    },
    cancel: () => {
      if (stroke) knife.bringBack();
      stroke = null;
    },
  });

  ctx.hint('Stryg over bollen for at skære. Tryk på panden for at riste.');
  if (!ctx.picked.has('cut')) stage.show({ ...ctx.bake, cut: WHOLE }, 'cut', { instant: true });
  const zoomTimer = setTimeout(
    () => {
      viewTweak.panIn = true;
      stage.view('board');
      settleTimer = setTimeout(pan.refresh, ZOOM_SECONDS);
    },
    still ? 0 : ZOOM_DELAY,
  );
  knife.rest();
  if (ctx.picked.has('cut')) pan.invite(ctx.bake.cut !== WHOLE);
  else if (!still) knife.demo();
  stage.wake();
  addEventListener('resize', pan.refresh);

  return () => {
    clearTimeout(zoomTimer);
    clearTimeout(settleTimer);
    viewTweak.panIn = false;
    pointer.off();
    watch.off();
    removeEventListener('resize', pan.refresh);
    motion.dispose();
    pan.dispose();
    knife.dispose();
    steam.dispose();
    stage.wake();
  };
};
