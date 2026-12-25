import { RANGES } from '../bake/options.js';
import { browning } from '../bake/rules.js';
import { DIAL } from '../stage/set-plan.js';
import { watchControls } from './control-watch.js';
import { createMotion } from './motion.js';
import { createDoor } from './oven-door.js';
import { createTray } from './oven-tray.js';
import { watchPointer } from './pointer-input.js';
import { createPulse } from './pulse.js';
import { createReadout } from './readout.js';
import { createSpace, grow, inside } from './space.js';

const HINGE = { x: 576, y: 508 };
const GLASS_AT = { x: 576, y: 442 };
const TRAY_DEPTH = 1.05;
const BAKE_RATE = 4;
const DIAL_GRAB = 44;
const DIAL_SWEEP = 120;
const TEMP_STEP = RANGES.temp.step;
const TEMP_SPAN = RANGES.temp.max - RANGES.temp.min;
const BLACK = 2.2;
const DRAG_FROM = 8;
const HOLD_MS = 240;
const FLICK = 450;
const SLIDE_SECONDS = 0.3;
const DOOR_SECONDS = 0.2;
const OUT_SECONDS = 0.38;
const LINGER = 1500;

const HINTS = {
  first: 'Drej på knappen. Skub så bakken op i ovnen.',
  ready: 'Hold på ruden. Slip, når bollen er klar.',
  again: 'Skub bakken ind igen for at bage mere.',
};

export const mount = ctx => {
  const { stage, still } = ctx;
  void import('./skaering.js');
  const space = createSpace(stage),
    motion = createMotion(stage, still),
    hinge = space.world(HINGE.x, HINGE.y),
    door = createDoor(stage, hinge),
    tray = createTray(stage, TRAY_DEPTH),
    dialPulse = createPulse(stage, space, motion),
    trayPulse = createPulse(stage, space, motion),
    glassPulse = createPulse(stage, space, motion),
    heat = createReadout(space, 'varme'),
    minutes = createReadout(space, 'tid');
  let baked = ctx.picked.has('minutes'),
    state = 'out',
    mode = null,
    moving = null,
    held = null,
    clock = 0,
    angle = 0,
    smoked = false,
    linger = 0;

  let seen = { ...ctx.bake },
    tried = false;
  const watch = watchControls(ctx, ['temp', 'minutes'], bake => {
    if (bake.minutes !== seen.minutes) {
      baked = true;
      tried = true;
      slideIn(false);
      showMinutes();
    } else if (!baked) rawShow();
    heatLabel();
    trayPulse.hide();
    glassPulse.hide();
    if (bake.temp !== seen.temp) dialPulse.hide();
    seen = { ...bake };
  });

  const sitOut = () => {
    door.set(1);
    tray.set(1);
  };
  const rawShow = () => stage.show(ctx.bake, 'proofed', { instant: true });
  const heatLabel = () => heat.show(`${ctx.bake.temp} °C`, DIAL.x - 2, DIAL.y + 52);
  const showMinutes = () => {
    minutes.show(`${ctx.bake.minutes} min.`, GLASS_AT.x, 346);
    clearTimeout(linger);
    if (state !== 'baking') linger = setTimeout(() => minutes.hide(), LINGER);
  };
  const stopMoving = () => {
    moving?.();
    moving = null;
  };
  const own = patch => {
    ctx.set(patch);
    watch.remember();
    seen = { ...ctx.bake };
  };

  function slideIn(first = true, then) {
    if (state === 'in' || state === 'baking') return then?.();
    stopMoving();
    state = 'busy';
    trayPulse.hide();
    if (!baked) {
      baked = true;
      if (first) own({ minutes: RANGES.minutes.min });
    }
    ctx.cue?.('tray-in', 1);
    moving = tray.glide(motion, tray.out, 0, still ? 0 : SLIDE_SECONDS, () => {
      moving = motion.tween(DOOR_SECONDS, part => door.set(1 - part), {
        done: () => {
          moving = null;
          state = 'in';
          ctx.cue?.('door-close', 1);
          ctx.hint(HINTS.ready);
          if (!tried) glassPulse.show(GLASS_AT.x, GLASS_AT.y, 76);
          then?.();
        },
      });
    });
  }

  const slideOut = () => {
    stopMoving();
    state = 'busy';
    ctx.cue?.('door-open', 1);
    moving = motion.tween(DOOR_SECONDS, part => door.set(part), {
      done: () => {
        moving = tray.glide(motion, tray.out, 1, still ? 0 : OUT_SECONDS, () => {
          moving = null;
          state = 'out';
          ctx.cue?.('tray-out', 1);
          ctx.hint(HINTS.again);
        });
      },
    });
  };

  const amountNow = () => Math.min(1, browning(ctx.bake) / BLACK);

  const startBake = () => {
    glassPulse.hide();
    clearTimeout(linger);
    state = 'baking';
    clock = ctx.bake.minutes;
    smoked = false;
    ctx.cue?.('bake-start', (ctx.bake.temp - RANGES.temp.min) / TEMP_SPAN);
    showMinutes();
    held.stop = motion.run(dt => {
      clock = Math.min(RANGES.minutes.max, clock + dt * BAKE_RATE);
      const whole = Math.floor(clock);
      if (whole !== ctx.bake.minutes) {
        own({ minutes: whole });
        showMinutes();
        ctx.cue?.('bake-tick', amountNow());
        if (!smoked && browning(ctx.bake) >= BLACK) {
          smoked = true;
          ctx.cue?.('oven-smoke', 1);
        }
      }
      return true;
    });
  };

  const endBake = () => {
    if (state !== 'baking') return;
    held?.stop?.();
    ctx.cue?.('bake-stop', amountNow());
    ctx.done();
    slideOut();
    linger = setTimeout(() => minutes.hide(), LINGER + 600);
  };

  const turnTo = point => {
    const dx = point.x - DIAL.x,
      dy = DIAL.y - point.y;
    if (Math.hypot(dx, dy) < 6) return;
    let degrees = (Math.atan2(dx, dy) * 180) / Math.PI;
    if (Math.abs(degrees) > DIAL_SWEEP) degrees = angle >= 0 ? DIAL_SWEEP : -DIAL_SWEEP;
    angle = degrees;
    const share = (degrees + DIAL_SWEEP) / (DIAL_SWEEP * 2),
      temp = RANGES.temp.min + Math.round((share * TEMP_SPAN) / TEMP_STEP) * TEMP_STEP;
    if (temp === ctx.bake.temp) return;
    own({ temp });
    if (!baked) rawShow();
    heatLabel();
    ctx.cue?.('dial-turn', share);
  };

  const pointer = watchPointer(space.root, {
    down: event => {
      const at = space.toSet(event.clientX, event.clientY);
      if (Math.hypot(at.x - DIAL.x, at.y - DIAL.y) <= Math.max(DIAL_GRAB, space.units(38))) {
        mode = { kind: 'dial' };
        dialPulse.hide();
        angle = ((ctx.bake.temp - RANGES.temp.min) / TEMP_SPAN) * DIAL_SWEEP * 2 - DIAL_SWEEP;
        heatLabel();
        turnTo(at);
        return;
      }
      if (state === 'baking' || state === 'busy') return false;
      if (state === 'in') {
        const zone = grow(stage.screenOf('oven'), 16);
        if (!inside(zone, { x: event.clientX, y: event.clientY })) return false;
        mode = { kind: 'bake' };
        held = {};
        tried = true;
        startBake();
        return;
      }
      stopMoving();
      mode = { kind: 'tray', start: event.clientY, from: tray.out, dragging: false, speed: 0 };
      trayPulse.hide();
      held = {
        timer: setTimeout(() => {
          if (mode?.kind === 'tray' && !mode.dragging) {
            mode.slid = true;
            slideIn(true, () => {
              if (mode?.kind === 'tray' && pointer.active) {
                mode = { kind: 'bake' };
                held = {};
                tried = true;
                startBake();
              }
            });
          }
        }, HOLD_MS),
      };
    },
    move: (event, start) => {
      if (mode?.kind === 'dial') return turnTo(space.toSet(event.clientX, event.clientY));
      if (mode?.kind !== 'tray' || mode.slid) return;
      const dy = event.clientY - mode.start;
      if (!mode.dragging && Math.abs(dy) > DRAG_FROM) {
        mode.dragging = true;
        clearTimeout(held.timer);
        door.set(1);
      }
      if (!mode.dragging) return;
      const gone = space.pixels(TRAY_DEPTH * 100);
      tray.set(mode.from + dy / gone);
      if (start.last && event.timeStamp > start.last.time)
        mode.speed = ((event.clientY - start.last.y) / (event.timeStamp - start.last.time)) * 1000;
      start.last = { y: event.clientY, time: event.timeStamp };
      stage.wake();
    },
    up: () => finish(false),
    cancel: () => finish(true),
  });

  const slideBack = () => {
    moving = tray.glide(motion, tray.out, 1, still ? 0 : OUT_SECONDS * 0.6, () => {
      moving = null;
    });
  };

  const finish = cancelled => {
    const kind = mode?.kind;
    if (kind === 'bake') endBake();
    if (kind === 'tray') {
      clearTimeout(held?.timer);
      if (!mode.slid) {
        const flick = -mode.speed > FLICK;
        if (!cancelled && (!mode.dragging || tray.out < 0.55 || flick)) slideIn(true);
        else slideBack();
      }
    }
    mode = null;
    held = null;
  };

  ctx.hint(baked ? HINTS.again : HINTS.first);
  sitOut();
  if (!baked) rawShow();
  else heatLabel();
  if (!baked) {
    dialPulse.show(DIAL.x, DIAL.y, 42);
    trayPulse.show(576, 440 + TRAY_DEPTH * 100, 78);
  }
  stage.wake();

  const onResize = () => {
    heat.place();
    minutes.place();
  };
  addEventListener('resize', onResize);

  return () => {
    pointer.off();
    watch.off();
    removeEventListener('resize', onResize);
    held?.stop?.();
    clearTimeout(held?.timer);
    clearTimeout(linger);
    motion.dispose();
    for (const item of [dialPulse, trayPulse, glassPulse, heat, minutes, door]) item.dispose();
    tray.restore();
    stage.wake();
  };
};
