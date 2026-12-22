import { between, lerp } from './sound-kit.js';

const pull = { at: 0, progress: 0 };

const slicerSpeed = progress => {
  const now = performance.now(),
    gap = Math.max(16, now - pull.at),
    speed = Math.abs(progress - pull.progress) / gap;
  pull.at = now;
  pull.progress = progress;
  return Math.min(1, speed * 900);
};

export const cuesBuild = {
  'knife-up': e => e.tone('triangle', 700, 620, 0.04, 0.06),
  spread: (e, a) => e.hiss(0.09, lerp(700, 1500, a), 0.9, lerp(0.03, 0.18, a)),
  'stroke-done': (e, a) => {
    const hz = lerp(520, 780, a);
    e.tone('triangle', hz, hz * 1.01, 0.16, 0.13);
    e.tone('sine', hz * 2, hz * 2, 0.1, 0.03, 0.03);
  },
  'stroke-lost': e => e.tone('sine', 220, 150, 0.18, 0.12),
  'knife-down': e => e.tone('triangle', 500, 380, 0.035, 0.07),
  'pot-lift': e => {
    e.tone('sine', 420, 520, 0.12, 0.1);
    e.hiss(0.06, 1800, 1, 0.04);
  },
  'pot-pour': (e, a, rt) => rt.loops.start(e, 'pour', 1),
  'butter-set': e => e.plop(0.28),
  'butter-wipe': e => e.hiss(0.18, 1800, 0.6, 0.12),
  'cheese-swipe': e => e.hiss(0.12, 900, 0.7, 0.1, 0, 'lowpass'),
  'cheese-take': (e, a) => e.tone('sine', lerp(420, 640, a), 170, 0.12, 0.28),
  'slicer-tick': (e, a) => {
    const hz = lerp(700, 1200, a);
    e.tone('square', hz, hz, 0.02, 0.045);
    e.hiss(0.015, 3800, 1.2, 0.05);
  },
  'slicer-pull': (e, a) => {
    const speed = slicerSpeed(a);
    if (speed > 0.05) e.hiss(0.08, lerp(2600, 4200, speed), 1.2, lerp(0.02, 0.17, speed));
  },
  'slice-cut': (e, a) => {
    for (let i = 0; i < 2 + Math.round(a * 2); i++)
      e.hiss(between(0.05, 0.08), between(1800, 3200), 1.2, lerp(0.22, 0.45, a), i * 0.035);
  },
  'slice-land': (e, a) => {
    e.tone('sine', lerp(240, 130, a), 70, 0.14, lerp(0.16, 0.4, a));
    e.hiss(0.1, 520, 0.7, lerp(0.08, 0.24, a), 0, 'lowpass');
  },
  'tool-pick': (e, a) => {
    const hz = lerp(500, 800, a);
    e.tone('square', hz, hz, 0.04, 0.05);
  },
  'grinder-turn': e => {
    for (let i = 0; i < 3; i++) e.hiss(0.03, between(2200, 3200), 1.4, 0.12, i * 0.045);
    e.tone('sawtooth', 92, 80, 0.14, 0.03);
  },
  'grain-land': (e, a) => e.tone('sine', between(1100, 1800), 700, 0.03, lerp(0.025, 0.07, a)),
  'salt-shake': (e, a) => e.hiss(0.1, 6500, 0.8, lerp(0.03, 0.18, a), 0, 'highpass'),
  'honey-draw': (e, a) => {
    e.hiss(0.1, 260, 0.8, lerp(0.02, 0.08, a), 0, 'lowpass');
    e.tone('sine', between(200, 260), 190, 0.1, 0.02);
  },
  'honey-run': e => {
    e.tone('sine', 330, 180, 0.3, 0.06);
    e.plop(0.12);
  },
  'jam-drop': e => e.plop(0.4),
};
