import { animals } from './animals.js';
import { beast } from './beast.js';
import { boats } from './boats.js';
import { createKit } from './kit.js';
import { land } from './land.js';
import { TRIMS } from './levels.js';
import { createLoops } from './loops.js';

const SOUNDS = { ...boats, ...animals, ...beast, ...land };
const MOST_AT_ONCE = 9;
const REPEAT_GAP = 0.05;
const KNEE = 0.6;
const CEILING = 0.89;

const softCurve = () => {
  const curve = new Float32Array(4097);
  for (let i = 0; i < curve.length; i++) {
    const x = (i / (curve.length - 1)) * 2 - 1;
    const size = Math.abs(x);
    const room = CEILING - KNEE;
    curve[i] = size <= KNEE ? x : Math.sign(x) * (KNEE + room * Math.tanh((size - KNEE) / room));
  }
  return curve;
};

export const createBank = (context, { trims = TRIMS } = {}) => {
  const kit = createKit(context);
  const master = context.createGain();
  const limiter = context.createWaveShaper();
  limiter.curve = softCurve();
  master.connect(limiter);
  limiter.connect(context.destination);
  const loops = createLoops(kit, master, trims);
  const voices = [];
  const lastPlayed = new Map();

  const drop = voice => {
    voice.bus.gain.setTargetAtTime(0, context.currentTime, 0.012);
    setTimeout(() => voice.bus.disconnect(), 90);
  };

  const prune = () => {
    for (let i = voices.length - 1; i >= 0; i--)
      if (voices[i].end < context.currentTime) voices.splice(i, 1)[0].bus.disconnect();
  };

  return {
    play(name, options = {}) {
      if (!Object.hasOwn(SOUNDS, name)) return;
      const now = context.currentTime;
      if (now - (lastPlayed.get(name) ?? -1) < REPEAT_GAP) return;
      lastPlayed.set(name, now);
      prune();
      if (name === 'tyv')
        for (let i = voices.length - 1; i >= 0; i--)
          if (voices[i].name === 'sekseren') drop(voices.splice(i, 1)[0]);
      while (voices.length >= MOST_AT_ONCE) drop(voices.shift());
      const bus = context.createGain();
      bus.gain.value = trims[name] ?? 1;
      bus.connect(master);
      const length = SOUNDS[name](kit, bus, options);
      voices.push({ name, bus, end: now + length + 0.1 });
    },
    loop: loops.set,
    hush() {
      voices.splice(0).forEach(drop);
      loops.hush();
    },
  };
};

export const SOUND_NAMES = Object.keys(SOUNDS);
