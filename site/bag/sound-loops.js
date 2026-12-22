import { between, lerp, unit } from './sound-kit.js';

const DEFS = {
  proof: {
    every: 110,
    idle: 2600,
    life: 9000,
    start: (state, amount) => (state.level = unit(amount)),
    update: (state, amount) => (state.level = unit(amount)),
    step: (engine, state, age) => {
      const level = Math.min(1, Math.max(state.level, unit(state.base + age / 6000)));
      const hz = lerp(190, 470, level);
      engine.tone('sine', hz, hz * 1.05, 0.22, 0.05);
      engine.tone('triangle', hz * 2, hz * 2.1, 0.12, 0.012);
    },
  },
  oven: {
    every: 90,
    idle: 3000,
    life: 16000,
    start: (state, amount) => {
      state.heat = unit(amount);
      state.dark = 0;
    },
    update: (state, amount) => (state.dark = unit(amount)),
    step: (engine, state, age, count) => {
      if (count % 5 === 0) {
        const hz = lerp(58, 96, state.heat);
        engine.tone('sine', hz, hz * 0.98, 0.5, lerp(0.045, 0.085, state.heat));
        engine.tone('triangle', hz * 2, hz * 1.97, 0.4, 0.012);
      }
      if (Math.random() < lerp(0.3, 0.85, state.dark))
        engine.hiss(
          between(0.015, 0.045),
          between(2600, 6500),
          1,
          lerp(0.03, 0.13, state.dark) * between(0.5, 1),
        );
    },
  },
  sizzle: {
    every: 55,
    idle: 4000,
    life: 1500,
    start: () => {},
    update: () => {},
    step: (engine, state, age) => {
      const fade = 1 - age / 1500;
      if (Math.random() < 0.8 * fade + 0.1)
        engine.hiss(
          between(0.02, 0.06),
          between(4200, 8200),
          1.4,
          0.1 * fade + 0.01,
          0,
          'highpass',
        );
      if (age < 200) engine.hiss(0.2, 2400, 0.6, 0.1, 0, 'bandpass');
    },
  },
  pour: {
    every: 85,
    idle: 4000,
    life: 900,
    start: () => {},
    update: () => {},
    step: (engine, state, age) => {
      const fade = Math.sin((Math.min(1, age / 900) * Math.PI) / 1.1);
      const hz = between(240, 420);
      engine.tone('sine', hz, hz * 0.62, 0.1, 0.08 * fade + 0.01);
      engine.hiss(0.09, 700, 0.7, 0.05 * fade + 0.005, 0, 'lowpass');
    },
  },
};

export const createLoops = awake => {
  const running = new Map();

  const stop = name => {
    const loop = running.get(name);
    if (!loop) return;
    clearInterval(loop.timer);
    running.delete(name);
  };

  const stopAll = () => [...running.keys()].forEach(stop);

  const start = (engine, name, amount) => {
    const def = DEFS[name];
    if (!def || !engine || !awake()) return;
    stop(name);
    const state = { level: 0, base: unit(amount), heat: 0, dark: 0 };
    def.start(state, amount);
    const loop = { state, born: performance.now(), touched: performance.now(), count: 0 };
    loop.timer = setInterval(() => {
      const now = performance.now(),
        age = now - loop.born;
      if (!awake() || age > def.life || now - loop.touched > def.idle) return stop(name);
      def.step(engine, state, age, loop.count++);
    }, def.every);
    running.set(name, loop);
  };

  const update = (name, amount) => {
    const loop = running.get(name);
    if (!loop) return;
    loop.touched = performance.now();
    DEFS[name].update(loop.state, amount);
  };

  return {
    start,
    update,
    stop,
    stopAll,
    get active() {
      return [...running.keys()];
    },
  };
};
