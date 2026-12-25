import * as THREE from '../../assets/three/three.module.min.js';
import { NICHES_PER_TURN } from '../scene/layout.js';
import { WALK_RADIUS } from '../scene/measures.js';
import { createFigure, readHat } from './walker-figure.js';
import { createInput } from './walker-input.js';
import { moodAt, moodFor } from './walker-moods.js';
import { createMotion } from './walker-motion.js';

const SLOT_WORLD = (WALK_RADIUS * Math.PI * 2) / NICHES_PER_TURN;
const CYCLES_PER_SLOT = 1.5;
const WALK_HOLD_MS = 120;
const TURN_RATE = 12.5;
const FADE_SECONDS = 0.26;
const IDLE_MS = 20000;
const IDLE_FRAME_MS = 66;
const BALL_PIVOT = [0.01, 0.46];
const MOVED = 0.0004;

const clamp = (value, low, high) => Math.min(high, Math.max(low, value));

export const createWalker = (stage, tower, layout, { still = false } = {}) => {
  const canvas = stage.renderer.domElement,
    top = layout.topSlot,
    stops = Array.from({ length: top + 1 }, (_, slot) => slot).filter(
      slot => slot === 0 || slot === top || layout.indexAt(slot) >= 0,
    ),
    motion = createMotion({ top, stops }),
    figure = createFigure(stage.walkerAnchor, stage.camera, canvas),
    moves = new Set(),
    arrivals = new Set(),
    taps = new Set(),
    now = () => performance.now();
  let locked = false,
    disposed = false,
    ready = false,
    frameId = 0,
    last = 0,
    lastShown = 0,
    focused = -2,
    facing = 1,
    turn = 1,
    dirAcc = 0,
    phase = 0,
    lastMoveAt = -1e9,
    activeUntil = 0,
    lastIdle = 0,
    blinkUntil = 0,
    blinkTimer = 0,
    resizeTimer = 0,
    arrivedAt = 0,
    dragFrom = 0,
    stillAccum = 0,
    mood = null,
    fade = null,
    puppet = null;

  const indexNow = () => layout.indexAt(Math.round(motion.shown));

  const measure = () => {
    const a = new THREE.Vector3(0, 0, WALK_RADIUS).project(stage.camera),
      b = new THREE.Vector3(1, 0, WALK_RADIUS).project(stage.camera);
    return { slotPixels: Math.abs(b.x - a.x) * 0.5 * canvas.clientWidth * SLOT_WORLD };
  };

  const publish = () => {
    const shown = motion.shown;
    if (shown === lastShown && focused !== -2) return;
    const moved = shown !== lastShown;
    lastShown = shown;
    stage.setProgress(shown);
    const index = indexNow();
    if (index !== focused) {
      focused = index;
      stage.focus(index);
    }
    if (moved) for (const fn of moves) fn(shown, index);
  };

  const arrive = instant => {
    const index = indexNow();
    if (Math.abs(motion.shown - arrivedAt) < 0.05) return;
    arrivedAt = motion.shown;
    activeUntil = now() + IDLE_MS;
    mood =
      !instant && index >= 0
        ? { kind: moodFor(index, tower.niches[index].total), start: now() }
        : null;
    for (const fn of arrivals) fn(index);
  };

  const compose = (time, dt) => {
    const pose = { dx: 0, dy: 0, sx: 1, sy: 1, tilt: 0, pivot: null };
    let frame = 'staa';
    const walking = time - lastMoveAt < WALK_HOLD_MS;
    if (puppet) {
      frame = puppet.frame;
      pose.tilt = puppet.tilt;
      pose.pivot = puppet.pivot;
    } else if (walking) frame = `gaa-${(Math.floor(phase * 6) % 6) + 1}`;
    else if (mood) {
      const step = moodAt(mood.kind, (time - mood.start) / 1000, still);
      if (step) {
        frame = step.frame;
        Object.assign(pose, {
          dx: step.dx ?? 0,
          dy: step.dy ?? 0,
          sx: step.sx ?? 1,
          sy: step.sy ?? 1,
          tilt: step.tilt ?? 0,
        });
      } else mood = null;
    }
    if (!puppet && !walking && !mood && !still) {
      const breath = Math.sin((time / 1000) * ((Math.PI * 2) / 2.8));
      pose.sy = 1 + 0.017 * breath;
      pose.sx = 1 - 0.009 * breath;
      if (time < blinkUntil) frame = 'blink';
    }
    const give = clamp(motion.give, -0.6, 0.6);
    if (give && !puppet) {
      pose.dx += give * 0.35;
      pose.tilt -= give * 0.5;
      pose.sx *= 1 + Math.abs(give) * 0.2;
      pose.sy *= 1 - Math.abs(give) * 0.2;
    }
    turn = still ? facing : turn + clamp(facing - turn, -TURN_RATE * dt, TURN_RATE * dt);
    const opacity = fade ? Math.abs(1 - 2 * Math.min(1, fade.t)) : 1;
    figure.show(frame);
    figure.place({ ...pose, turn, opacity });
    return walking;
  };

  function kick() {
    if (frameId || disposed || document.hidden) return;
    last = now();
    frameId = requestAnimationFrame(tick);
  }

  function tick(time) {
    frameId = 0;
    if (disposed) return;
    const dt = Math.min(0.05, (time - last) / 1000) || 0.016;
    last = time;
    let rested = false;
    if (!locked) {
      if (fade) {
        fade.t += dt / FADE_SECONDS;
        if (fade.t >= 0.5 && !fade.done) {
          fade.done = true;
          motion.reset(fade.slot);
        }
        if (fade.t >= 1) {
          fade = null;
          rested = true;
        }
      } else rested = motion.step(dt);
      const delta = motion.shown - lastShown;
      if (Math.abs(delta) > MOVED) {
        lastMoveAt = time;
        mood = null;
        activeUntil = time + IDLE_MS;
        phase += Math.abs(delta) * CYCLES_PER_SLOT;
        dirAcc = Math.sign(delta) === Math.sign(dirAcc) ? dirAcc + delta : delta;
        if (Math.abs(dirAcc) > 0.06) facing = Math.sign(dirAcc);
      }
      publish();
      if (rested) arrive(false);
    }
    const idleOnly =
      motion.resting &&
      !fade &&
      !mood &&
      turn === facing &&
      time >= blinkUntil &&
      time - lastMoveAt > WALK_HOLD_MS;
    if (ready && !(idleOnly && time - lastIdle < IDLE_FRAME_MS)) {
      if (idleOnly) lastIdle = time;
      const walking = compose(time, dt);
      stage.wake();
      const busy =
        !motion.resting || walking || mood || turn !== facing || fade || time < blinkUntil;
      if (busy || (!locked && !still && time < activeUntil)) kick();
      return;
    }
    if (!motion.resting || fade || mood || (!still && time < activeUntil)) kick();
  }

  const goTo = (slot, { instant = false } = {}) => {
    const target = clamp(slot, 0, top);
    if (instant) {
      motion.reset(target);
      lastMoveAt = -1e9;
      mood = null;
      fade = null;
      publish();
      arrive(true);
      if (ready) compose(now(), 0.016);
      stage.wake();
    } else if (locked) return;
    else if (still) fade = { t: 0, slot: target, done: false };
    else motion.goTo(target);
    activeUntil = now() + IDLE_MS;
    kick();
  };

  const stepBy = count => {
    if (locked || !count) return;
    goTo(motion.stopStep(fade ? fade.slot : motion.target, count));
  };

  const stillSteps = () => {
    const steps =
      Math.abs(stillAccum) < 0.4
        ? 0
        : Math.sign(stillAccum) * Math.max(1, Math.round(Math.abs(stillAccum)));
    stillAccum = 0;
    stepBy(steps);
  };

  const input = createInput(canvas, {
    measure,
    locked: () => locked,
    on: {
      grab: () => {
        stillAccum = 0;
        if (still) return;
        motion.grab();
        dragFrom = motion.pos;
        kick();
      },
      drag: slots => {
        if (still) stillAccum = slots;
        else motion.moveAim(dragFrom + slots);
        kick();
      },
      nudge: slots => {
        if (still) stillAccum += slots;
        else motion.shiftAim(slots);
        kick();
      },
      release: speed => {
        if (still) return stillSteps();
        motion.release(speed);
        kick();
      },
      tap: (x, y) => taps.forEach(fn => fn(x, y)),
      step: stepBy,
      edge: toTop => goTo(toTop ? top : 0),
    },
  });

  const blink = () => {
    blinkTimer = setTimeout(blink, 2600 + Math.random() * 3400);
    if (locked || still || document.hidden) return;
    blinkUntil = now() + 130;
    kick();
  };
  if (!still) blinkTimer = setTimeout(blink, 1800);

  const dress = () => {
    if (!puppet || puppet.frame !== 'kugle') figure.setHat(readHat());
  };
  const onResize = () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => figure.rebake().then(() => ready && stage.wake()), 80);
  };
  const onVisible = () => !document.hidden && kick();
  document.addEventListener('hat:skift', dress);
  addEventListener('storage', dress);
  addEventListener('resize', onResize);
  document.addEventListener('visibilitychange', onVisible);

  figure.ready.then(() => {
    if (disposed) return;
    stage.walkerAnchor.getObjectByName('pladsholder')?.removeFromParent();
    dress();
    ready = true;
    compose(now(), 0.016);
    stage.wake();
    kick();
  });

  const applyPuppet = next => {
    puppet = next;
    if (ready) {
      compose(now(), 0.016);
      stage.wake();
    }
    if (!(locked && next)) kick();
  };

  publish();

  return {
    get progress() {
      return motion.shown;
    },
    get nearest() {
      return indexNow();
    },
    goTo,
    stepBy,
    lock: on => {
      locked = Boolean(on);
      input.cancel();
      if (locked) {
        motion.reset(motion.shown);
        mood = null;
        fade = null;
      } else {
        motion.reset(stage.progress);
        lastShown = stage.progress;
        focused = -2;
        publish();
        kick();
      }
    },
    onMove: fn => (moves.add(fn), () => moves.delete(fn)),
    onArrive: fn => (arrivals.add(fn), () => arrivals.delete(fn)),
    onTap: fn => (taps.add(fn), () => taps.delete(fn)),
    figure: {
      ready: figure.ready,
      holder: figure.holder,
      mesh: figure.mesh,
      get frame() {
        return figure.frame;
      },
      hat: id => figure.setHat(id),
      pose: (name, tilt = 0) => applyPuppet(name ? { frame: name, tilt, pivot: null } : null),
      ball: (on, angle = 0) =>
        applyPuppet(on ? { frame: 'kugle', tilt: angle, pivot: BALL_PIVOT } : null),
      face: sign => {
        facing = sign < 0 ? -1 : 1;
        turn = facing;
      },
      picture: figure.picture,
    },
    dispose: () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(blinkTimer);
      clearTimeout(resizeTimer);
      input.dispose();
      document.removeEventListener('hat:skift', dress);
      removeEventListener('storage', dress);
      removeEventListener('resize', onResize);
      document.removeEventListener('visibilitychange', onVisible);
      figure.dispose();
      moves.clear();
      arrivals.clear();
      taps.clear();
    },
  };
};
