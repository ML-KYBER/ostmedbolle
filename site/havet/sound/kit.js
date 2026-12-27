import { randomBetween } from '../../assets/js/core/random.js';

const LEAD = 0.008;
const SILENT = 0.0001;

export const vary = (value, amount = 0.05) => value * randomBetween(1 - amount, 1 + amount);

const fillNoise = (context, seconds) => {
  const buffer = context.createBuffer(1, context.sampleRate * seconds, context.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  return buffer;
};

export const createKit = context => {
  const noiseBuffer = fillNoise(context, 2);

  const filter = (type, frequency, q = 0.7) => {
    const node = context.createBiquadFilter();
    node.type = type;
    node.frequency.value = frequency;
    node.Q.value = q;
    return node;
  };

  const envelope = (out, start, length, peak, attack, hold) => {
    const node = context.createGain();
    const rise = Math.min(attack, length * 0.5);
    const top = start + rise;
    const end = start + length;
    node.gain.value = 0;
    node.gain.setValueAtTime(0, start);
    node.gain.linearRampToValueAtTime(peak, top);
    node.gain.setValueAtTime(peak, top + Math.max(0, Math.min(hold, length - rise - 0.02)));
    node.gain.exponentialRampToValueAtTime(peak * 0.004 + SILENT * 0.01, end - 0.006);
    node.gain.linearRampToValueAtTime(0, end);
    node.connect(out);
    return node;
  };

  const lfo = (target, rate, depth, start, end) => {
    const osc = context.createOscillator();
    const amount = context.createGain();
    osc.frequency.value = rate;
    amount.gain.value = depth;
    osc.connect(amount);
    amount.connect(target);
    osc.start(start);
    osc.stop(end);
  };

  const sweep = (param, points, start, length) => {
    param.setValueAtTime(points[0], start);
    for (let i = 1; i < points.length; i++)
      param.exponentialRampToValueAtTime(points[i], start + (length * i) / (points.length - 1));
  };

  /** One wave from the strength of each overtone. The phases are spread, so it has no sharp peaks. */
  const waveOf = strengths => {
    const real = new Float32Array(strengths.length + 1);
    const imag = new Float32Array(strengths.length + 1);
    strengths.forEach((strength, i) => {
      const phase = (Math.PI * i * (i + 1)) / strengths.length;
      real[i + 1] = strength * Math.sin(phase);
      imag[i + 1] = strength * Math.cos(phase);
    });
    return context.createPeriodicWave(real, imag);
  };

  const tone = (
    out,
    {
      at = 0,
      length = 0.2,
      freq = 440,
      type = 'sine',
      overtones,
      gain = 0.2,
      attack = 0.008,
      hold = 0,
      vibrato,
      low,
      band,
      q,
    },
  ) => {
    const start = context.currentTime + LEAD + at;
    const osc = context.createOscillator();
    const env = envelope(out, start, length, gain, attack, hold);
    if (overtones) osc.setPeriodicWave(waveOf(overtones));
    else osc.type = type;
    sweep(osc.frequency, [].concat(freq), start, length);
    if (vibrato) lfo(osc.frequency, vibrato[0], vibrato[1], start, start + length);
    let tail = env;
    if (low || band) {
      tail = filter(low ? 'lowpass' : 'bandpass', low || band, q);
      tail.connect(env);
    }
    osc.connect(tail);
    osc.start(start);
    osc.stop(start + length + 0.01);
  };

  const noise = (
    out,
    {
      at = 0,
      length = 0.2,
      freq = 1000,
      type = 'bandpass',
      q = 0.8,
      gain = 0.2,
      attack = 0.008,
      hold = 0,
      flutter,
    },
  ) => {
    const start = context.currentTime + LEAD + at;
    const source = context.createBufferSource();
    const shape = filter(type, [].concat(freq)[0], q);
    const env = envelope(out, start, length, gain, attack, hold);
    source.buffer = noiseBuffer;
    source.loop = true;
    sweep(shape.frequency, [].concat(freq), start, length);
    source.connect(shape);
    if (flutter) {
      const shaker = context.createGain();
      shaker.gain.value = 0.6;
      lfo(shaker.gain, flutter, 0.4, start, start + length);
      shape.connect(shaker);
      shaker.connect(env);
    } else shape.connect(env);
    source.start(start, Math.random() * 1.5);
    source.stop(start + length + 0.01);
  };

  return { context, tone, noise, filter };
};
