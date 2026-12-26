import { randomBetween } from '../../assets/js/core/random.js';

const SECONDS = 4;
const TAU = Math.PI * 2;
const SLEEP = 2.5;

const bake = (context, paint) => {
  const rate = context.sampleRate;
  const buffer = context.createBuffer(1, rate * SECONDS, rate);
  const data = buffer.getChannelData(0);
  paint(data, rate);
  let top = 0;
  for (let i = 0; i < data.length; i++) top = Math.max(top, Math.abs(data[i]));
  for (let i = 0; i < data.length; i++) data[i] /= top || 1;
  return buffer;
};

const bed = (data, rate, level, swell, cycles, soft) => {
  let last = 0;
  for (let i = 0; i < data.length; i++) {
    last += (Math.random() * 2 - 1 - last) * soft;
    const wave = 1 - swell + swell * Math.sin((TAU * cycles * i) / data.length) ** 2;
    data[i] += last * level * wave;
  }
};

const blip = (data, rate, { at, length, from, to, level }) => {
  const count = Math.floor(length * rate);
  const start = Math.floor(at * rate);
  let phase = 0;
  for (let i = 0; i < count; i++) {
    const part = i / count;
    phase += (TAU * (from + (to - from) * part)) / rate;
    data[(start + i) % data.length] += Math.sin(phase) * Math.sin(Math.PI * part) ** 2 * level;
  }
};

const LOOPS = {
  water: {
    gain: 0.1,
    type: 'lowpass',
    freq: [350, 1800],
    rate: [0.85, 1.15],
    paint: (data, rate) => {
      bed(data, rate, 1, 0.55, 5, 0.3);
      for (let i = 0; i < 26; i++) {
        const pitch = randomBetween(280, 700);
        blip(data, rate, {
          at: randomBetween(0, SECONDS),
          length: randomBetween(0.03, 0.08),
          from: pitch,
          to: pitch * 1.7,
          level: 0.09,
        });
      }
    },
  },
  wind: {
    gain: 0.1,
    type: 'bandpass',
    q: 1.3,
    freq: [320, 900],
    rate: [0.9, 1.2],
    paint: (data, rate) => bed(data, rate, 1, 0.7, 3, 0.5),
  },
  rain: {
    gain: 0.1,
    type: 'highpass',
    freq: [2400, 1100],
    rate: [1, 1],
    paint: (data, rate) => {
      bed(data, rate, 0.35, 0.2, 7, 0.8);
      for (let i = 0; i < 520; i++) {
        const pitch = randomBetween(1800, 4800);
        blip(data, rate, {
          at: randomBetween(0, SECONDS),
          length: randomBetween(0.004, 0.012),
          from: pitch,
          to: pitch * 0.8,
          level: randomBetween(0.1, 0.45),
        });
      }
    },
  },
  fog: {
    gain: 0.1,
    type: 'lowpass',
    freq: [500, 500],
    rate: [1, 1],
    paint: (data, rate) => {
      bed(data, rate, 0.12, 0.6, 1, 0.05);
      for (let i = 0; i < data.length; i++) {
        const t = i / rate;
        const swell = 0.7 + 0.3 * Math.sin((TAU * t) / SECONDS);
        data[i] +=
          (Math.sin(TAU * 82 * t) * 0.5 +
            Math.sin(TAU * 123 * t) * 0.3 +
            Math.sin(TAU * 164.5 * t) * 0.2) *
          swell;
      }
    },
  },
  harbour: {
    gain: 0.1,
    type: 'lowpass',
    freq: [900, 1600],
    rate: [1, 1],
    paint: (data, rate) => {
      bed(data, rate, 0.5, 0.85, 4, 0.12);
      for (const at of [0.4, 1.5, 1.72, 2.9])
        blip(data, rate, { at, length: 0.11, from: 240, to: 420, level: 0.35 });
      for (const at of [0.9, 3.3])
        blip(data, rate, { at, length: 0.3, from: 140, to: 190, level: 0.18 });
    },
  },
  slosh: {
    gain: 0.1,
    type: 'lowpass',
    freq: [600, 1900],
    rate: [0.8, 1.3],
    paint: (data, rate) => {
      bed(data, rate, 0.35, 0.6, 12, 0.2);
      for (let i = 0; i < 70; i++) {
        const pitch = randomBetween(130, 340);
        blip(data, rate, {
          at: randomBetween(0, SECONDS),
          length: randomBetween(0.04, 0.09),
          from: pitch,
          to: pitch * randomBetween(1.6, 2.4),
          level: 0.25,
        });
      }
    },
  },
};

export const createLoops = (kit, out, trims) => {
  const { context } = kit;
  const running = new Map();
  let timer = 0;

  const start = name => {
    const spec = LOOPS[name];
    const source = context.createBufferSource();
    const filter = kit.filter(spec.type, spec.freq[0], spec.q);
    const gain = context.createGain();
    source.buffer = bake(context, spec.paint);
    source.loop = true;
    gain.gain.value = 0;
    source.connect(filter);
    filter.connect(gain);
    gain.connect(out);
    source.start();
    const loop = { spec, source, filter, gain, level: 0, quietSince: 0, trim: trims[name] ?? 1 };
    running.set(name, loop);
    if (!timer) timer = setInterval(sweep, 1000);
    return loop;
  };

  const stop = (name, fade) => {
    const loop = running.get(name);
    if (!loop) return;
    running.delete(name);
    loop.gain.gain.setTargetAtTime(0, context.currentTime, fade / 4);
    loop.source.onended = () => loop.gain.disconnect();
    loop.source.stop(context.currentTime + fade + 0.05);
    if (!running.size) {
      clearInterval(timer);
      timer = 0;
    }
  };

  function sweep() {
    for (const [name, loop] of running)
      if (!loop.level && context.currentTime - loop.quietSince > SLEEP) stop(name, 0.1);
  }

  return {
    set(name, value) {
      if (!Object.hasOwn(LOOPS, name)) return;
      const level = value > 0.005 ? Math.min(1, value) : 0;
      let loop = running.get(name);
      if (!loop) {
        if (!level) return;
        loop = start(name);
      }
      if (level === loop.level || (level && Math.abs(level - loop.level) < 0.01)) return;
      const { spec } = loop;
      const now = context.currentTime;
      if (!level) loop.quietSince = now;
      loop.level = level;
      loop.gain.gain.setTargetAtTime(spec.gain * loop.trim * level ** 1.4, now, 0.15);
      loop.filter.frequency.setTargetAtTime(
        spec.freq[0] + (spec.freq[1] - spec.freq[0]) * level,
        now,
        0.2,
      );
      loop.source.playbackRate.setTargetAtTime(
        spec.rate[0] + (spec.rate[1] - spec.rate[0]) * level,
        now,
        0.3,
      );
    },
    hush() {
      for (const name of [...running.keys()]) stop(name, 0.3);
    },
  };
};
