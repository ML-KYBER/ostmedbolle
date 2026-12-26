import { randomBetween } from '../../assets/js/core/random.js';
import { lerp } from './kit.js';

export const cuesBake = {
  'dough-swipe': (sound, amount) =>
    sound.hiss(0.12, lerp(380, 720, amount), 0.7, lerp(0.05, 0.22, amount), 0, 'lowpass'),
  'dough-pick': (sound, amount) => {
    sound.tone('sine', lerp(300, 440, amount), 150, 0.12, 0.2);
    sound.hiss(0.05, 900, 0.8, 0.06, 0, 'lowpass');
  },
  'dough-drop': sound => {
    sound.tone('sine', 150, 55, 0.22, 0.34);
    sound.hiss(0.22, 520, 0.6, 0.28, 0, 'lowpass');
    sound.hiss(0.32, 2600, 0.6, 0.05, 0.04, 'highpass');
  },
  'proof-start': (sound, amount, loops) => loops.start(sound, 'proof', amount),
  'proof-tick': (sound, amount, loops) => {
    loops.update('proof', amount);
    sound.tone('triangle', 1500, 1150, 0.04, 0.06);
    sound.hiss(0.02, 3200, 1, 0.04);
  },
  'proof-limit': sound => {
    sound.tone('sine', 392, 388, 0.9, 0.16);
    sound.tone('triangle', 588, 580, 0.6, 0.05, 0.01);
  },
  'proof-stop': (sound, amount, loops) => loops.stop('proof'),
  'proof-sink': (sound, amount, loops) => {
    loops.stop('proof');
    sound.tone('sine', 280, 90, 0.7, 0.15);
    sound.hiss(0.5, 320, 0.6, 0.12, 0, 'lowpass');
  },
  'dial-turn': (sound, amount) => {
    const hz = lerp(520, 980, amount);
    sound.tone('square', hz, hz * 0.9, 0.025, 0.05);
    sound.hiss(0.02, 3200, 1.2, 0.05);
  },
  'tray-in': sound => {
    sound.hiss(0.36, 600, 0.6, 0.18, 0, 'lowpass');
    sound.tone('square', 190, 140, 0.08, 0.06, 0.3);
  },
  'door-close': sound => {
    sound.tone('sine', 130, 52, 0.22, 0.32);
    sound.hiss(0.14, 380, 0.7, 0.2, 0, 'lowpass');
  },
  'bake-start': (sound, amount, loops) => loops.start(sound, 'oven', amount),
  'bake-tick': (sound, amount, loops) => {
    loops.update('oven', amount);
    sound.tone('sine', lerp(1000, 560, amount), lerp(940, 520, amount), 0.05, 0.04);
  },
  'oven-smoke': sound => {
    sound.puff();
    sound.tone('sawtooth', 120, 96, 0.5, 0.04);
  },
  'bake-stop': (sound, amount, loops) => {
    loops.stop('oven');
    sound.tone('sine', 220, 130, 0.1, 0.08);
  },
  'door-open': sound => {
    sound.tone('sawtooth', 90, 140, 0.28, 0.035);
    sound.hiss(0.3, 700, 0.6, 0.12, 0, 'lowpass');
  },
  'tray-out': sound => {
    sound.hiss(0.3, 650, 0.6, 0.16, 0, 'lowpass');
    sound.tone('square', 150, 110, 0.07, 0.05, 0.26);
  },
  'knife-draw': (sound, amount) =>
    sound.hiss(0.07, lerp(2200, 4200, amount), 1.4, lerp(0.025, 0.2, amount)),
  'knife-cut': (sound, amount) => {
    for (let i = 0; i < 3; i++)
      sound.hiss(
        randomBetween(0.05, 0.09),
        randomBetween(1800, 3400),
        1.2,
        lerp(0.2, 0.55, amount),
        i * 0.03,
      );
    sound.tone('sine', 210, 90, 0.1, lerp(0.06, 0.16, amount));
  },
  'toast-on': (sound, amount, loops) => {
    loops.start(sound, 'sizzle', 1);
    sound.tone('sine', 420, 520, 0.08, 0.07);
  },
  'toast-off': (sound, amount, loops) => {
    loops.stop('sizzle');
    sound.tone('sine', 520, 330, 0.08, 0.07);
  },
};
