import { STEAM_COLOUR } from '../bun/colours.js';
import { createPuffs } from '../bun/puffs.js';
import { viewTweak } from '../stage/views.js';
import { LAYERS } from '../stage/toon-kit.js';
import { createRay } from './board-ray.js';
import { watchControls } from './control-watch.js';
import { createTrail } from './cut-trail.js';
import { createMotion, smooth } from './motion.js';
import { watchPointer } from './pointer-input.js';
import { createPulse } from './pulse.js';
import { createBreadKnife } from './prop-bread-knife.js';
import { createSpace, grow, inside, widen } from './space.js';

const HEIGHT = 0.12;
const REST = { x: -0.5, z: 0.95 };
const DEMO_FROM = { x: -0.9, z: 0.1 };
const REST_TURN = Math.PI;
const KNIFE_SCALE = 0.85;
const START_PX = 6;
const CUT_SHARE = 1.5;
const TAP_PX = 12;
const TAP_MS = 500;
const DEMO_SECONDS = 3;
const DEMO_SWEEP = 1.5;
const DEMO_LIMIT = 12;
const RETURN_SECONDS = 0.3;
const STEAM_SECONDS = 1.8;
const PAN_GRAB = 6;
const ZOOM_DELAY = 800;
const HIT = 56;

const turnToward = (from, to, share) => {
  let gap = (to - from) % (Math.PI * 2);
  if (gap > Math.PI) gap -= Math.PI * 2;
  if (gap < -Math.PI) gap += Math.PI * 2;
  return from + gap * share;
};

export const mount = ctx => {
  const { stage, still } = ctx;
  void import('./smoer.js');
  const { carrier, kit } = stage,
    bun = stage.bun,
    space = createSpace(stage),
    motion = createMotion(stage, still),
    ray = createRay(stage),
    knife = createBreadKnife(stage),
    trail = createTrail(stage, carrier),
    panPulse = createPulse(stage, space, motion),
    puffs = [carrier, stage.anchors.pan].map(parent => {
      const steam = createPuffs(kit, STEAM_COLOUR, { count: 8, lined: false });
      kit.layer(steam.mesh, LAYERS.puff);
      parent.add(steam.mesh);
      return steam;
    });
  knife.group.scale.setScalar(KNIFE_SCALE);
  carrier.add(knife.group);
  let mode = null,
    turn = REST_TURN,
    demo = null,
    giveBack = null,
    cutting = false,
    panned = false,
    steaming = null;

  const watch = watchControls(ctx, ['cut'], bake => {
    showPan(bake.cut === 0 ? false : true);
  });

  const radius = () => bun.userData.form?.radius ?? 0.62;
  const place = (x, z, heading) => {
    knife.group.position.set(x, HEIGHT, z);
    knife.group.rotation.y = heading;
    stage.wake();
  };
  const rest = () => place(REST.x, REST.z, REST_TURN);

  const visiblePan = () => {
    const zone = stage.screenOf('pan'),
      bounds = space.root.getBoundingClientRect(),
      left = Math.max(zone.x, bounds.left),
      top = Math.max(zone.y, bounds.top),
      right = Math.min(zone.x + zone.width, bounds.right),
      bottom = Math.min(zone.y + zone.height, bounds.bottom);
    if (right - left < 8 || bottom - top < 8) return null;
    const wide = widen({ x: left, y: top, width: right - left, height: bottom - top }, HIT);
    return {
      x: Math.min(Math.max(wide.x, bounds.left), bounds.right - wide.width),
      y: Math.min(Math.max(wide.y, bounds.top), bounds.bottom - wide.height),
      width: wide.width,
      height: wide.height,
    };
  };

  const showPan = on => {
    const zone = visiblePan();
    if (!on || !zone || panned) return panPulse.hide();
    const at = space.toSet(zone.x + zone.width / 2, zone.y + zone.height / 2);
    panPulse.show(
      at.x,
      at.y,
      Math.max(30, Math.min(54, space.units(Math.min(zone.width, zone.height)) * 0.42)),
    );
  };

  const steam = (index, x, y, z) => {
    if (still) return;
    steaming?.();
    let clock = 0,
      gap = 0;
    steaming = motion.run(dt => {
      clock += dt;
      gap -= dt;
      if (clock < STEAM_SECONDS && gap <= 0) {
        puffs[index].emit(x + Math.sin(clock * 7) * 0.2, y, z + Math.cos(clock * 5) * 0.1, 0.11);
        gap = 0.2;
      }
      const live = puffs[index].step(dt);
      if (clock >= STEAM_SECONDS && !live) {
        steaming = null;
        return false;
      }
      return true;
    });
  };

  const commit = value => {
    ctx.set({ cut: value });
    ctx.done();
    watch.remember();
  };

  const cut = speed => {
    cutting = true;
    commit(ctx.bake.cut === 2 ? 2 : 1);
    ctx.cue?.('knife-cut', Math.min(1, speed));
    showPan(true);
  };

  const toggle = () => {
    const on = ctx.bake.cut !== 2;
    panned = true;
    commit(on ? 2 : 1);
    ctx.cue?.(on ? 'toast-on' : 'toast-off', 1);
    panPulse.hide();
    if (on) {
      const top = (bun.userData.form?.height ?? 0.6) + 0.1;
      steam(0, 0, top, 0);
      steam(1, 0, 0.2, 0);
    }
  };

  const stopDemo = () => {
    demo?.();
    demo = null;
    knife.group.visible = true;
    trail.clear();
    trail.fade(1);
  };

  const startDemo = () => {
    rest();
    if (still) return;
    let clock = 0;
    demo = motion.run(dt => {
      clock += dt;
      if (clock > DEMO_LIMIT) {
        trail.clear();
        knife.group.visible = true;
        rest();
        demo = null;
        return false;
      }
      const phase = clock % DEMO_SECONDS;
      if (phase < DEMO_SWEEP) {
        const t = smooth(phase / DEMO_SWEEP),
          x = DEMO_FROM.x + (0.9 - DEMO_FROM.x) * t;
        place(x, DEMO_FROM.z, REST_TURN);
        trail.add(x + 0.05, DEMO_FROM.z);
        trail.fade(1);
      } else if (phase > DEMO_SWEEP + 0.6) {
        trail.clear();
        knife.group.visible = false;
      }
      if (phase < DEMO_SWEEP) knife.group.visible = true;
      return true;
    });
  };

  const bringBack = () => {
    const from = {
      x: knife.group.position.x,
      z: knife.group.position.z,
      turn: knife.group.rotation.y,
    };
    const start = turn;
    giveBack = motion.tween(
      still ? 0 : RETURN_SECONDS,
      part => {
        place(
          from.x + (REST.x - from.x) * part,
          from.z + (REST.z - from.z) * part,
          turnToward(start, REST_TURN, part),
        );
        trail.fade(1 - part);
      },
      {
        done: () => {
          trail.clear();
          trail.fade(1);
          giveBack = null;
        },
      },
    );
    turn = REST_TURN;
  };

  const follow = (event, state) => {
    const hit = ray.onPlane(carrier, HEIGHT, event.clientX, event.clientY);
    if (!hit) return;
    if (state.last) {
      const dx = hit.x - state.last.x,
        dz = hit.z - state.last.z,
        step = Math.hypot(dx, dz);
      if (step > 0.004) {
        turn = turnToward(turn, Math.atan2(dz, -dx), 0.35);
        if (Math.hypot((hit.x + state.last.x) / 2, (hit.z + state.last.z) / 2) < radius() * 1.02)
          state.across += step;
        state.speed = step;
        trail.add(hit.x, hit.z);
        state.last = { x: hit.x, z: hit.z };
        if (!cutting && state.across >= radius() * CUT_SHARE) cut(state.speed * 8);
        ctx.cue?.('knife-draw', Math.min(1, step * 12));
      }
    } else {
      state.last = { x: hit.x, z: hit.z };
      trail.clear();
      trail.add(hit.x, hit.z);
    }
    place(hit.x, hit.z, turn);
  };

  const pointer = watchPointer(space.root, {
    down: event => {
      const zone = visiblePan();
      if (zone && inside(grow(zone, PAN_GRAB), { x: event.clientX, y: event.clientY })) {
        mode = { kind: 'pan' };
        return;
      }
      giveBack?.();
      giveBack = null;
      stopDemo();
      cutting = false;
      mode = { kind: 'knife', last: null, across: 0, speed: 0 };
      follow(event, mode);
    },
    move: event => {
      if (mode?.kind === 'knife') follow(event, mode);
    },
    up: (event, start) => {
      if (mode?.kind === 'pan') {
        const near = Math.hypot(event.clientX - start.x, event.clientY - start.y) < TAP_PX;
        if (near && event.timeStamp - start.time < TAP_MS) toggle();
      } else if (mode?.kind === 'knife') bringBack();
      mode = null;
    },
    cancel: () => {
      if (mode?.kind === 'knife') bringBack();
      mode = null;
    },
  });

  ctx.hint('Stryg over bollen for at skære. Tryk på panden for at riste.');
  if (!ctx.picked.has('cut')) stage.show({ ...ctx.bake, cut: 0 }, 'cut', { instant: true });
  let settle = 0;
  const zoom = setTimeout(
    () => {
      viewTweak.panIn = true;
      stage.view('board');
      settle = setTimeout(() => panPulse.shown && showPan(true), 800);
    },
    still ? 0 : ZOOM_DELAY,
  );
  rest();
  if (ctx.picked.has('cut')) showPan(ctx.bake.cut !== 0);
  else startDemo();
  stage.wake();

  const onResize = () => {
    if (panPulse.shown) showPan(true);
  };
  addEventListener('resize', onResize);

  return () => {
    clearTimeout(zoom);
    clearTimeout(settle);
    viewTweak.panIn = false;
    pointer.off();
    watch.off();
    removeEventListener('resize', onResize);
    motion.dispose();
    for (const item of [panPulse, trail, knife]) item.dispose();
    for (const steamPuffs of puffs) steamPuffs.dispose();
    stage.wake();
  };
};
