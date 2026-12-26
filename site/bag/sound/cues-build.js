import { randomBetween } from '../../assets/js/core/random.js';
import { lerp } from './kit.js';

const pull = { at: 0, progress: 0 };

const slicerSpeed = progress => {
  const now = performance.now();
  const gap = Math.max(16, now - pull.at);
  const speed = Math.abs(progress - pull.progress) / gap;
  pull.at = now;
  pull.progress = progress;
  return Math.min(1, speed * 900);
};

export const cuesBuild = {
  'knife-up': sound => sound.tone('triangle', 700, 620, 0.04, 0.06),
  spread: (sound, amount) =>
    sound.hiss(0.09, lerp(700, 1500, amount), 0.9, lerp(0.03, 0.18, amount)),
  'stroke-done': (sound, amount) => {
    const hz = lerp(520, 780, amount);
    sound.tone('triangle', hz, hz * 1.01, 0.16, 0.13);
    sound.tone('sine', hz * 2, hz * 2, 0.1, 0.03, 0.03);
  },
  'stroke-lost': sound => sound.tone('sine', 220, 150, 0.18, 0.12),
  'knife-down': sound => sound.tone('triangle', 500, 380, 0.035, 0.07),
  'pot-lift': sound => {
    sound.tone('sine', 420, 520, 0.12, 0.1);
    sound.hiss(0.06, 1800, 1, 0.04);
  },
  'pot-pour': (sound, amount, loops) => loops.start(sound, 'pour', 1),
  'butter-set': sound => sound.plop(0.28),
  'butter-wipe': sound => sound.hiss(0.18, 1800, 0.6, 0.12),
  'cheese-swipe': sound => sound.hiss(0.12, 900, 0.7, 0.1, 0, 'lowpass'),
  'cheese-take': (sound, amount) => sound.tone('sine', lerp(420, 640, amount), 170, 0.12, 0.28),
  'slicer-tick': (sound, amount) => {
    const hz = lerp(700, 1200, amount);
    sound.tone('square', hz, hz, 0.02, 0.045);
    sound.hiss(0.015, 3800, 1.2, 0.05);
  },
  'slicer-pull': (sound, amount) => {
    const speed = slicerSpeed(amount);
    if (speed > 0.05) sound.hiss(0.08, lerp(2600, 4200, speed), 1.2, lerp(0.02, 0.17, speed));
  },
  'slice-cut': (sound, amount) => {
    for (let i = 0; i < 2 + Math.round(amount * 2); i++)
      sound.hiss(
        randomBetween(0.05, 0.08),
        randomBetween(1800, 3200),
        1.2,
        lerp(0.22, 0.45, amount),
        i * 0.035,
      );
  },
  'slice-land': (sound, amount) => {
    sound.tone('sine', lerp(240, 130, amount), 70, 0.14, lerp(0.16, 0.4, amount));
    sound.hiss(0.1, 520, 0.7, lerp(0.08, 0.24, amount), 0, 'lowpass');
  },
  'tool-pick': (sound, amount) => {
    const hz = lerp(500, 800, amount);
    sound.tone('square', hz, hz, 0.04, 0.05);
  },
  'grinder-turn': sound => {
    for (let i = 0; i < 3; i++) sound.hiss(0.03, randomBetween(2200, 3200), 1.4, 0.12, i * 0.045);
    sound.tone('sawtooth', 92, 80, 0.14, 0.03);
  },
  'grain-land': (sound, amount) =>
    sound.tone('sine', randomBetween(1100, 1800), 700, 0.03, lerp(0.025, 0.07, amount)),
  'salt-shake': (sound, amount) =>
    sound.hiss(0.1, 6500, 0.8, lerp(0.03, 0.18, amount), 0, 'highpass'),
  'honey-draw': (sound, amount) => {
    sound.hiss(0.1, 260, 0.8, lerp(0.02, 0.08, amount), 0, 'lowpass');
    sound.tone('sine', randomBetween(200, 260), 190, 0.1, 0.02);
  },
  'honey-run': sound => {
    sound.tone('sine', 330, 180, 0.3, 0.06);
    sound.plop(0.12);
  },
  'jam-drop': sound => sound.plop(0.4),
};
