import { storage } from '../../assets/js/core/storage.js';
import { cuesBake } from './cues-bake.js';
import { cuesBuild } from './cues-build.js';
import { cuesFlow } from './cues-flow.js';
import { createLoops } from './loops.js';

const CUES = { ...cuesBake, ...cuesBuild, ...cuesFlow };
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
  let engine = null;
  let isOn = false;
  let ownsFlag = false;
  let isHolding = false;
  const last = new Map();
  const isAwake = () => isOn && engine?.live && !document.hidden;
  const loops = createLoops(isAwake);

  const paint = () => {
    button.setAttribute('aria-pressed', String(isOn));
    button.setAttribute('aria-label', isOn ? 'Slå lyden fra' : 'Slå lyden til');
  };

  const hold = () => {
    if (!ownsFlag || isHolding) return;
    storage.set(FLAG, '1');
    isHolding = true;
  };

  const release = () => {
    if (!isHolding) return;
    storage.set(FLAG, '0');
    isHolding = false;
  };

  const enable = () => {
    if (!engine.on) {
      engine.toggle();
      ownsFlag = true;
      isHolding = true;
      return;
    }
    hold();
    if (!engine.live) engine.init();
  };

  const welcome = () => {
    const plop = () => isOn && engine.live && engine.plop(0.3);
    if (engine.live) plop();
    else engine.init().then(plop);
  };

  const cue = (name, amount = 1) => {
    const play = CUES[name];
    if (!play || !isAwake()) return;
    const now = performance.now();
    if (now - (last.get(name) ?? -1e9) < (GAPS[name] ?? GAP)) return;
    last.set(name, now);
    play(engine, amount, loops);
  };

  const turnOff = () => {
    isOn = false;
    loops.stopAll();
    release();
    paint();
  };

  const turnOn = () => {
    isOn = true;
    paint();
    if (!engine) return;
    enable();
    welcome();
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
    loops.stopAll();
    release();
  };

  const back = () => {
    if (isOn && engine) hold();
  };

  const onGesture = () => {
    if (isOn && engine && !document.hidden && !engine.live) enable();
  };

  button.addEventListener('click', () => (isOn ? turnOff() : turnOn()));
  addEventListener('pointerdown', onGesture, { capture: true, passive: true });
  addEventListener('keydown', onGesture, true);
  document.addEventListener('visibilitychange', () => (document.hidden ? leave() : back()));
  addEventListener('pagehide', leave);
  addEventListener('pageshow', back);
  if (document.readyState === 'complete') loadLater();
  else addEventListener('load', loadLater, { once: true });
  paint();

  return { cue, stop: loops.stopAll };
};
