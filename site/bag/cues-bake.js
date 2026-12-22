import { between, lerp } from './sound-kit.js';

export const cuesBake = {
  'dough-swipe': (e, a) => e.hiss(0.12, lerp(380, 720, a), 0.7, lerp(0.05, 0.22, a), 0, 'lowpass'),
  'dough-pick': (e, a) => {
    e.tone('sine', lerp(300, 440, a), 150, 0.12, 0.2);
    e.hiss(0.05, 900, 0.8, 0.06, 0, 'lowpass');
  },
  'dough-drop': e => {
    e.tone('sine', 150, 55, 0.22, 0.34);
    e.hiss(0.22, 520, 0.6, 0.28, 0, 'lowpass');
    e.hiss(0.32, 2600, 0.6, 0.05, 0.04, 'highpass');
  },
  'proof-start': (e, a, rt) => rt.loops.start(e, 'proof', a),
  'proof-tick': (e, a, rt) => {
    rt.loops.update('proof', a);
    e.tone('triangle', 1500, 1150, 0.04, 0.06);
    e.hiss(0.02, 3200, 1, 0.04);
  },
  'proof-limit': e => {
    e.tone('sine', 392, 388, 0.9, 0.16);
    e.tone('triangle', 588, 580, 0.6, 0.05, 0.01);
  },
  'proof-stop': (e, a, rt) => rt.loops.stop('proof'),
  'proof-sink': (e, a, rt) => {
    rt.loops.stop('proof');
    e.tone('sine', 280, 90, 0.7, 0.15);
    e.hiss(0.5, 320, 0.6, 0.12, 0, 'lowpass');
  },
  'dial-turn': (e, a) => {
    const hz = lerp(520, 980, a);
    e.tone('square', hz, hz * 0.9, 0.025, 0.05);
    e.hiss(0.02, 3200, 1.2, 0.05);
  },
  'tray-in': e => {
    e.hiss(0.36, 600, 0.6, 0.18, 0, 'lowpass');
    e.tone('square', 190, 140, 0.08, 0.06, 0.3);
  },
  'door-close': e => {
    e.tone('sine', 130, 52, 0.22, 0.32);
    e.hiss(0.14, 380, 0.7, 0.2, 0, 'lowpass');
  },
  'bake-start': (e, a, rt) => rt.loops.start(e, 'oven', a),
  'bake-tick': (e, a, rt) => {
    rt.loops.update('oven', a);
    e.tone('sine', lerp(1000, 560, a), lerp(940, 520, a), 0.05, 0.04);
  },
  'oven-smoke': e => {
    e.puff();
    e.tone('sawtooth', 120, 96, 0.5, 0.04);
  },
  'bake-stop': (e, a, rt) => {
    rt.loops.stop('oven');
    e.tone('sine', 220, 130, 0.1, 0.08);
  },
  'door-open': e => {
    e.tone('sawtooth', 90, 140, 0.28, 0.035);
    e.hiss(0.3, 700, 0.6, 0.12, 0, 'lowpass');
  },
  'tray-out': e => {
    e.hiss(0.3, 650, 0.6, 0.16, 0, 'lowpass');
    e.tone('square', 150, 110, 0.07, 0.05, 0.26);
  },
  'knife-draw': (e, a) => e.hiss(0.07, lerp(2200, 4200, a), 1.4, lerp(0.025, 0.2, a)),
  'knife-cut': (e, a) => {
    for (let i = 0; i < 3; i++)
      e.hiss(between(0.05, 0.09), between(1800, 3400), 1.2, lerp(0.2, 0.55, a), i * 0.03);
    e.tone('sine', 210, 90, 0.1, lerp(0.06, 0.16, a));
  },
  'toast-on': (e, a, rt) => {
    rt.loops.start(e, 'sizzle', 1);
    e.tone('sine', 420, 520, 0.08, 0.07);
  },
  'toast-off': (e, a, rt) => {
    rt.loops.stop('sizzle');
    e.tone('sine', 520, 330, 0.08, 0.07);
  },
};
