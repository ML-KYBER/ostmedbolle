import * as THREE from '../../assets/three/three.module.min.js';
import { clamp } from '../../assets/js/core/numbers.js';
import { SLOT_ANGLE } from '../scene/layout.js';
import { WALK_RADIUS } from '../scene/measures.js';
import { createFigure, readHat } from './walker-figure.js';
import { createInput } from './walker-input.js';
import { createLook } from './walker-look.js';
import { FIRST_STEP, createLoop } from './walker-loop.js';
import { moodFor } from './walker-moods.js';
import { createMotion } from './walker-motion.js';
import { createProgress } from './walker-progress.js';
import { createTravel } from './walker-travel.js';

const SLOT_WORLD = WALK_RADIUS * SLOT_ANGLE;
const MOVED = 0.0004;
const REBAKE_MS = 80;

const stopsOf = layout =>
  Array.from({ length: layout.topSlot + 1 }, (_, slot) => slot).filter(
    slot => slot === 0 || slot === layout.topSlot || layout.indexAt(slot) >= 0,
  );

const slotPixels = (camera, canvas) => {
  const left = new THREE.Vector3(0, 0, WALK_RADIUS).project(camera);
  const right = new THREE.Vector3(1, 0, WALK_RADIUS).project(camera);
  return Math.abs(right.x - left.x) * 0.5 * canvas.clientWidth * SLOT_WORLD;
};

const startBlinking = ({ state, look, kick }) => {
  const blink = () => {
    setTimeout(blink, 2600 + Math.random() * 3400);
    if (state.locked || document.hidden) return;
    look.blink(performance.now());
    kick();
  };
  setTimeout(blink, 1800);
};

const createDrag = ({ motion, still, stepBy, kick }) => {
  let from = 0;
  let slotsWhenStill = 0;
  const stepWhenStill = () => {
    const size = Math.abs(slotsWhenStill);
    const count = size < 0.4 ? 0 : Math.sign(slotsWhenStill) * Math.max(1, Math.round(size));
    slotsWhenStill = 0;
    stepBy(count);
  };
  return {
    grab: () => {
      slotsWhenStill = 0;
      if (still) return;
      motion.grab();
      from = motion.pos;
      kick();
    },
    drag: slots => {
      if (still) slotsWhenStill = slots;
      else motion.moveAim(from + slots);
      kick();
    },
    nudge: slots => {
      if (still) slotsWhenStill += slots;
      else motion.shiftAim(slots);
      kick();
    },
    release: speed => {
      if (still) return stepWhenStill();
      motion.release(speed);
      kick();
    },
  };
};

const createView = ({ stage, look, travel, state }) => {
  const show = (time, dt) => look.show(time, dt, travel.opacity());
  return {
    draw: (time, dt) => {
      show(time, dt);
      stage.wake();
    },
    showNow: () => {
      if (state.ready) show(performance.now(), FIRST_STEP);
    },
  };
};

const createFigureControls = ({ figure, look, refresh }) => {
  const poseWith = set => (isPosed, tilt) => {
    set(isPosed, tilt);
    refresh(isPosed);
  };
  return {
    mesh: figure.mesh,
    hat: figure.setHat,
    pose: poseWith(look.pose),
    ball: poseWith(look.ball),
    face: look.face,
    picture: figure.picture,
  };
};

const watchPage = ({ figure, dress, redraw, kick }) => {
  let resizeTimer = 0;
  document.addEventListener('hat:change', dress);
  addEventListener('storage', dress);
  addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => figure.rebake().then(redraw), REBAKE_MS);
  });
  document.addEventListener('visibilitychange', kick);
};

export const createWalker = (stage, tower, layout, { still = false } = {}) => {
  const canvas = stage.renderer.domElement;
  const top = layout.topSlot;
  const motion = createMotion({ top, stops: stopsOf(layout) });
  const figure = createFigure(stage.walkerAnchor, stage.camera, canvas);
  const look = createLook({ figure, motion, still });
  const progress = createProgress({ stage, layout, motion });
  const travel = createTravel({ motion, still });
  const state = { locked: false, ready: false };
  const view = createView({ stage, look, travel, state });
  const tapListeners = [];
  const now = () => performance.now();

  const arrive = instant => {
    if (!progress.isNewStop()) return;
    const index = progress.nearest();
    const hasMood = !instant && index >= 0;
    loop.stayActive(now());
    look.setMood(hasMood && moodFor(index, tower.niches[index].total), now());
    progress.arrive();
  };

  const advance = (time, dt) => {
    const hasRested = travel.step(dt);
    const delta = progress.waiting();
    if (Math.abs(delta) > MOVED) {
      look.moved(delta, time);
      loop.stayActive(time);
    }
    progress.publish();
    if (hasRested) arrive(false);
  };

  const loop = createLoop({ state, travel, look, still, advance, draw: view.draw });
  const { kick } = loop;

  const jumpTo = slot => {
    travel.standAt(slot);
    look.stand();
    progress.publish();
    arrive(true);
    view.showNow();
    stage.wake();
  };

  const goTo = (slot, { instant = false } = {}) => {
    const target = clamp(slot, 0, top);
    if (instant) jumpTo(target);
    else if (state.locked) return;
    else travel.goTo(target);
    loop.stayActive(now());
    kick();
  };

  const stepBy = count => {
    if (state.locked || !count) return;
    goTo(motion.stopStep(travel.target(), count));
  };

  const input = createInput(canvas, {
    slotPixels: () => slotPixels(stage.camera, canvas),
    locked: () => state.locked,
    on: {
      ...createDrag({ motion, still, stepBy, kick }),
      tap: (x, y) => tapListeners.forEach(listener => listener(x, y)),
      step: stepBy,
      edge: toTop => goTo(toTop ? top : 0),
    },
  });

  const lock = on => {
    state.locked = on;
    input.cancel();
    if (on) {
      travel.standAt(motion.shown);
      look.setMood(null);
      return;
    }
    motion.reset(stage.progress);
    progress.restart();
    kick();
  };

  const dress = () => {
    if (!look.isBall()) figure.setHat(readHat());
  };

  const refresh = isPosed => {
    view.showNow();
    if (state.ready) stage.wake();
    if (!(state.locked && isPosed)) kick();
  };

  if (!still) startBlinking({ state, look, kick });
  watchPage({ figure, dress, redraw: () => state.ready && stage.wake(), kick });
  figure.ready.then(() => {
    stage.walkerAnchor.getObjectByName('pladsholder')?.removeFromParent();
    dress();
    state.ready = true;
    refresh();
  });
  progress.publish();

  return {
    get progress() {
      return motion.shown;
    },
    get nearest() {
      return progress.nearest();
    },
    goTo,
    stepBy,
    lock,
    onMove: progress.onMove,
    onArrive: progress.onArrive,
    onTap: listener => tapListeners.push(listener),
    figure: createFigureControls({ figure, look, refresh }),
  };
};
