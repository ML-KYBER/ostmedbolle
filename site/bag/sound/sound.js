import { cuesBake } from './cues-bake.js';
import { cuesBuild } from './cues-build.js';
import { cuesFlow } from './cues-flow.js';
import { storage } from '../../assets/js/core/utils.js';
import { createLoops } from './loops.js';

const TABLE = { ...cuesBake, ...cuesBuild, ...cuesFlow };
const GAPS = {
  'grain-land': 60,
  spread: 45,
  'knife-draw': 45,
  'slicer-pull': 45,
  'dough-swipe': 60,
};
const GAP = 28;
const FLAG = 'bmo-lyd';
const IDLE_MS = 4000;
const LATE_MS = 1500;

export const createBagSound = button => {
  let engine = null,
    wanted = false,
    restore = false,
    held = false;
  const last = new Map();
  const awake = () => wanted && engine !== null && engine.live && !document.hidden;
  const loops = createLoops(awake);
  const rt = { loops };

  const paint = () => {
    button.setAttribute('aria-pressed', String(wanted));
    button.setAttribute('aria-label', wanted ? 'Slå lyden fra' : 'Slå lyden til');
  };

  const stop = () => loops.stopAll();

  const hold = () => {
    if (!restore || held) return;
    storage.set(FLAG, '1');
    held = true;
  };

  const release = () => {
    if (!held) return;
    storage.set(FLAG, '0');
    held = false;
  };

  const enable = () => {
    if (!engine.on) {
      engine.toggle();
      restore = true;
      held = true;
      return;
    }
    hold();
    if (!engine.live) engine.init();
  };

  const welcome = () => {
    const plop = () => wanted && engine.live && engine.plop(0.3);
    if (engine.live) plop();
    else engine.init().then(plop);
  };

  const cue = (name, amount = 1) => {
    const play = TABLE[name];
    if (!play || !awake()) return;
    const now = performance.now();
    if (now - (last.get(name) ?? -1e9) < (GAPS[name] ?? GAP)) return;
    last.set(name, now);
    play(engine, amount, rt);
  };

  const toggle = () => {
    if (wanted) {
      wanted = false;
      stop();
      release();
      paint();
      return false;
    }
    wanted = true;
    paint();
    if (engine) {
      enable();
      welcome();
    }
    return true;
  };

  const load = async () => {
    try {
      engine = (await import('../../assets/js/core/sound.js')).sound;
    } catch {
      engine = null;
    }
  };

  const loadLater = () => {
    if (typeof requestIdleCallback === 'function') requestIdleCallback(load, { timeout: IDLE_MS });
    else setTimeout(load, LATE_MS);
  };

  const leave = () => {
    stop();
    release();
  };

  const back = () => {
    if (wanted && engine) hold();
  };

  const onGesture = () => {
    if (wanted && engine && !document.hidden && !engine.live) enable();
  };

  button.addEventListener('click', toggle);
  addEventListener('pointerdown', onGesture, { capture: true, passive: true });
  addEventListener('keydown', onGesture, true);
  document.addEventListener('visibilitychange', () => (document.hidden ? leave() : back()));
  addEventListener('pagehide', leave);
  addEventListener('pageshow', back);
  if (document.readyState === 'complete') loadLater();
  else addEventListener('load', loadLater, { once: true });
  paint();

  return {
    cue,
    stop,
    toggle,
    get on() {
      return wanted;
    },
    get loops() {
      return loops.active;
    },
  };
};
