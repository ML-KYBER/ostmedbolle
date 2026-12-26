import { storage } from '../assets/js/core/storage.js';
import { randomBetween } from '../assets/js/core/random.js';

const SCALE = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24];
const BASE_HZ = 330;
const WIND_MS = 1300;
const RUMBLE_MS = 170;
const SITE_FLAG = 'bmo-lyd';
const IDLE_MS = 1500;

const writeFlag = value => storage.set(SITE_FLAG, value);

const whenIdle = fn =>
  'requestIdleCallback' in window
    ? requestIdleCallback(fn, { timeout: IDLE_MS })
    : setTimeout(fn, 200);

export const createTowerSound = () => {
  let engine = null;
  let loading = null;
  let wanted = false;
  let restore = false;
  let windTimer = 0;
  let rumbleTimer = 0;
  let windWanted = false;
  let riding = false;
  let speed = 0;
  let flip = false;

  const awake = () => wanted && engine && engine.live && !document.hidden;

  const gust = () => {
    if (!awake()) return;
    engine.hiss(randomBetween(1.4, 2.6), randomBetween(380, 720), 0.7, randomBetween(0.05, 0.1));
    if (Math.random() < 0.3)
      engine.tone('sine', randomBetween(620, 760), randomBetween(520, 640), 1.1, 0.012);
  };

  const rumble = () => {
    if (!awake()) return;
    const level = Math.min(1.3, speed / 5.6);
    engine.hiss(0.24, 110 + level * 90, 0.7, 0.07 + level * 0.12, 0, 'lowpass');
    engine.tone('sawtooth', 50 + level * 22, 46 + level * 18, 0.22, 0.022 + level * 0.03);
  };

  const stopLoops = () => {
    clearInterval(windTimer);
    clearInterval(rumbleTimer);
    windTimer = rumbleTimer = 0;
  };

  const startWind = () => {
    if (windTimer) return;
    gust();
    windTimer = setInterval(gust, WIND_MS);
  };

  const startRumble = () => {
    if (!rumbleTimer) rumbleTimer = setInterval(rumble, RUMBLE_MS);
  };

  const startLoops = () => {
    if (!wanted || document.hidden) return;
    if (windWanted) startWind();
    if (riding) startRumble();
  };

  const playNote = total => {
    if (!awake()) return;
    const semitones = SCALE[Math.max(0, Math.min(SCALE.length - 1, Math.round(total * 2)))];
    const hz = BASE_HZ * Math.pow(2, semitones / 12);
    engine.tone('triangle', hz, hz * 1.003, 0.6, 0.1);
    engine.tone('sine', hz * 2, hz * 2, 0.35, 0.03, 0.02);
  };

  const load = () => {
    loading ??= import('../assets/js/core/sound.js')
      .then(module => (engine = module.sound))
      .catch(() => (loading = null));
    return loading;
  };

  const enableSite = () => {
    if (engine.on) return;
    engine.toggle();
    restore = true;
  };

  const gesture = () => {
    if (!wanted || !engine || engine.live) return;
    enableSite();
    engine.init();
  };

  const leave = () => {
    stopLoops();
    if (restore) writeFlag('0');
  };

  const back = () => {
    if (wanted && restore) writeFlag('1');
    startLoops();
  };

  if (document.readyState === 'complete') whenIdle(load);
  else addEventListener('load', () => whenIdle(load), { once: true });
  addEventListener('pointerdown', gesture, { capture: true, passive: true });
  addEventListener('keydown', gesture, { capture: true, passive: true });
  addEventListener('pagehide', leave);
  addEventListener('pageshow', back);
  document.addEventListener('visibilitychange', () => (document.hidden ? leave() : back()));

  return {
    get on() {
      return wanted;
    },
    get live() {
      return Boolean(wanted && engine?.live);
    },
    toggle: () => {
      if (wanted) {
        wanted = false;
        stopLoops();
        if (restore) engine?.toggle();
        restore = false;
        return false;
      }
      wanted = true;
      if (engine) {
        enableSite();
        engine.init().then(() => playNote(4));
      } else load();
      startLoops();
      return true;
    },
    step: () => {
      if (!awake()) return;
      flip = !flip;
      const low = flip ? 176 : 150;
      engine.tone('sine', low, 62, 0.08, 0.13);
      engine.hiss(0.05, 1500, 1.1, 0.06);
      engine.tone('sine', low * 0.8, 56, 0.2, 0.04, 0.14);
      engine.hiss(0.12, 900, 0.8, 0.025, 0.14);
    },
    note: playNote,
    wind: active => {
      windWanted = active;
      if (active && wanted) startWind();
      else if (!active && windTimer) {
        clearInterval(windTimer);
        windTimer = 0;
      }
    },
    rideStart: () => {
      speed = 0;
      riding = true;
      if (!wanted) return;
      if (awake()) engine.whoosh();
      startRumble();
    },
    rideSpeed: value => {
      speed = value;
    },
    bump: () => {
      if (!awake()) return;
      engine.hiss(0.14, 260, 0.7, 0.4, 0, 'lowpass');
      engine.tone('sine', 150, 52, 0.18, 0.22);
      engine.tone('square', 340, 130, 0.06, 0.07);
    },
    rideEnd: () => {
      riding = false;
      clearInterval(rumbleTimer);
      rumbleTimer = 0;
    },
    fanfare: () => {
      if (!awake()) return;
      engine.fanfare();
      engine.tone('sine', 1568, 1568, 0.5, 0.05, 0.4);
    },
  };
};
