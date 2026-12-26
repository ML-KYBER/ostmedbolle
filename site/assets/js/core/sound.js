import { storage } from './storage.js';
import { randomBetween } from './random.js';

export const sound = (() => {
  let audioCtx = null;
  let masterGain = null;
  let noiseBuffer = null;
  let enabled = storage.get('bmo-lyd') !== '0';
  const createContext = () => {
    if (audioCtx) return;
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return;
    let context = null;
    try {
      context = new AudioContextClass();
      noiseBuffer = context.createBuffer(1, context.sampleRate * 2, context.sampleRate);
    } catch (e) {
      context?.close().catch(() => {});
      return;
    }
    audioCtx = context;
    masterGain = audioCtx.createGain();
    masterGain.gain.value = enabled ? 0.5 : 0;
    masterGain.connect(audioCtx.destination);
    const samples = noiseBuffer.getChannelData(0);
    for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
  };
  const init = () => {
    createContext();
    if (!audioCtx) return Promise.resolve();
    if (audioCtx.state === 'running') return Promise.resolve();
    let attempt;
    try {
      attempt = Promise.resolve(audioCtx.resume());
    } catch (e) {
      return Promise.resolve();
    }
    return attempt.catch(() => {});
  };
  createContext();
  const canPlay = () => audioCtx && enabled;
  const instrumentsFor = getOutput => ({
    tone(type, startFreq, endFreq, duration, volume, delay = 0) {
      const t = audioCtx.currentTime + delay;
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(startFreq, t);
      osc.frequency.exponentialRampToValueAtTime(endFreq, t + duration);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(volume, t + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + duration);
      osc.connect(gain);
      gain.connect(getOutput());
      osc.start(t);
      osc.stop(t + duration + 0.02);
    },
    hiss(duration, freq, quality, volume, delay = 0, type = 'bandpass') {
      const t = audioCtx.currentTime + delay;
      const source = audioCtx.createBufferSource();
      const filter = audioCtx.createBiquadFilter();
      const gain = audioCtx.createGain();
      source.buffer = noiseBuffer;
      filter.type = type;
      filter.frequency.value = freq;
      filter.Q.value = quality;
      gain.gain.setValueAtTime(volume, t);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + duration);
      source.connect(filter);
      filter.connect(gain);
      gain.connect(getOutput());
      source.start(t, Math.random() * 0.5, duration + 0.05);
    },
  });
  const { tone, hiss } = instrumentsFor(() => masterGain);
  return {
    init,
    get on() {
      return enabled;
    },
    get live() {
      return !!canPlay() && audioCtx.state === 'running';
    },
    toggle() {
      enabled = !enabled;
      storage.set('bmo-lyd', enabled ? '1' : '0');
      init();
      if (masterGain) masterGain.gain.value = enabled ? 0.5 : 0;
      return enabled;
    },
    crunch() {
      if (canPlay())
        for (let i = 0; i < 4; i++)
          hiss(
            randomBetween(0.05, 0.09),
            randomBetween(1800, 3600),
            1.2,
            randomBetween(0.35, 0.6),
            i * randomBetween(0.025, 0.045),
          );
    },
    plop(volume = 0.45) {
      if (canPlay()) tone('sine', randomBetween(520, 640), 170, 0.14, volume);
    },
    av() {
      if (canPlay()) {
        tone('square', 320, 110, 0.28, 0.12);
        hiss(0.12, 400, 0.8, 0.3, 0, 'lowpass');
      }
    },
    swat() {
      if (canPlay()) {
        hiss(0.18, 1200, 0.6, 0.35);
        tone('triangle', 900, 300, 0.12, 0.12);
      }
    },
    gold() {
      if (canPlay())
        [784, 988, 1175, 1568].forEach((freq, i) =>
          tone('triangle', freq, freq * 1.01, 0.18, 0.22, i * 0.06),
        );
    },
    combo() {
      if (canPlay())
        [660, 880].forEach((freq, i) => tone('square', freq, freq, 0.09, 0.08, i * 0.07));
    },
    over() {
      if (canPlay())
        [523, 392, 262].forEach((freq, i) =>
          tone('triangle', freq, freq * 0.98, 0.3, 0.2, i * 0.16),
        );
    },
    disco() {
      if (!canPlay()) return null;
      const bus = audioCtx.createGain();
      const lead = 0.06;
      const beatLength = 0.5;
      const roots = [110, 87.31, 130.81, 98, 110];
      const chords = [
        [440, 523.25, 659.25],
        [349.23, 440, 523.25],
        [392, 523.25, 659.25],
        [392, 493.88, 587.33],
        [440, 523.25, 659.25],
      ];
      const band = instrumentsFor(() => bus);
      bus.connect(masterGain);
      band.hiss(1.4, 7000, 0.5, 0.16, lead, 'highpass');
      band.tone('sawtooth', 220, 880, 0.5, 0.035, lead);
      for (let beat = 0; beat < 19; beat++) {
        const t = lead + beat * beatLength;
        const bar = beat >> 2;
        const rootFreq = roots[bar];
        band.tone('sine', 180, 45, 0.3, 0.55, t);
        band.hiss(0.02, 2500, 0.8, 0.12, t, 'bandpass');
        band.hiss(0.09, 9000, 0.7, 0.11, t + beatLength / 2, 'highpass');
        for (const offset of [0.25, 0.75])
          band.hiss(0.025, 11000, 0.7, 0.045, t + beatLength * offset, 'highpass');
        band.tone('triangle', rootFreq, rootFreq, 0.2, 0.22, t);
        band.tone('square', rootFreq * 2, rootFreq * 2, 0.13, 0.045, t + beatLength / 2);
        if (beat % 2) {
          band.hiss(0.13, 1500, 1.1, 0.28, t, 'bandpass');
          band.hiss(0.05, 1500, 1.1, 0.2, t + 0.014, 'bandpass');
          for (const note of chords[bar])
            band.tone('square', note, note, 0.13, 0.03, t + beatLength / 2);
        }
        if (beat % 8 === 7)
          for (const offset of [0.25, 0.375]) band.tone('sine', 1000, 220, 0.2, 0.18, t + offset);
      }
      const endTime = lead + 19 * beatLength;
      band.tone('sawtooth', 260, 28, 0.55, 0.07, endTime);
      band.tone('sine', 140, 24, 0.6, 0.35, endTime);
      band.hiss(0.45, 800, 0.7, 0.14, endTime, 'lowpass');
      return {
        lead: lead + (audioCtx.outputLatency || 0),
        stop() {
          const time = audioCtx.currentTime;
          bus.gain.setValueAtTime(bus.gain.value, time);
          bus.gain.linearRampToValueAtTime(0, time + 0.08);
          setTimeout(() => bus.disconnect(), 200);
        },
      };
    },
    breathe() {
      if (!canPlay()) return () => {};
      const output = audioCtx.createGain();
      const hum = audioCtx.createOscillator();
      const humGain = audioCtx.createGain();
      output.gain.setValueAtTime(0.0001, audioCtx.currentTime);
      output.gain.setTargetAtTime(1, audioCtx.currentTime, 0.8);
      output.connect(masterGain);
      hum.type = 'sine';
      hum.frequency.value = 52;
      humGain.gain.value = 0.05;
      hum.connect(humGain);
      humGain.connect(output);
      hum.start();
      let alive = true;
      let nextAt = audioCtx.currentTime + 0.5;
      let timer = 0;
      const cycle = () => {
        if (!alive) return;
        const source = audioCtx.createBufferSource();
        const filter = audioCtx.createBiquadFilter();
        const envelope = audioCtx.createGain();
        source.buffer = noiseBuffer;
        source.loop = true;
        filter.type = 'bandpass';
        filter.Q.value = 0.8;
        filter.frequency.setValueAtTime(480, nextAt);
        filter.frequency.linearRampToValueAtTime(900, nextAt + 1.1);
        filter.frequency.linearRampToValueAtTime(360, nextAt + 3.0);
        envelope.gain.setValueAtTime(0.0001, nextAt);
        envelope.gain.exponentialRampToValueAtTime(0.08, nextAt + 0.9);
        envelope.gain.exponentialRampToValueAtTime(0.006, nextAt + 1.35);
        envelope.gain.exponentialRampToValueAtTime(0.06, nextAt + 1.9);
        envelope.gain.exponentialRampToValueAtTime(0.0001, nextAt + 3.2);
        source.connect(filter);
        filter.connect(envelope);
        envelope.connect(output);
        source.start(nextAt);
        source.stop(nextAt + 3.3);
        nextAt += 4.6;
        timer = setTimeout(cycle, Math.max(100, (nextAt - audioCtx.currentTime - 1) * 1000));
      };
      cycle();
      return () => {
        if (!alive) return;
        alive = false;
        clearTimeout(timer);
        const time = audioCtx.currentTime;
        output.gain.cancelScheduledValues(time);
        output.gain.setTargetAtTime(0.0001, time, 0.25);
        hum.stop(time + 1.5);
        setTimeout(() => output.disconnect(), 1800);
      };
    },
    boom(strength) {
      if (canPlay()) {
        hiss(0.6 + strength * 0.6, 260, 0.6, 0.5 + strength * 0.3, 0, 'lowpass');
        tone('sine', 160, 40, 0.5, 0.5);
        for (let i = 0; i < 3; i++)
          hiss(0.08, randomBetween(1800, 3200), 1.2, 0.4, 0.05 + i * 0.04);
      }
    },
    hop() {
      if (canPlay()) tone('square', 300, 620, 0.09, 0.07);
    },
    puff() {
      if (canPlay()) {
        hiss(0.16, 900, 0.7, 0.32, 0, 'lowpass');
        tone('sine', 220, 120, 0.1, 0.12);
      }
    },
    pling(step = 1) {
      if (!canPlay()) return;
      const freq = 880 * Math.pow(2, Math.min(12, step - 1) / 12);
      tone('triangle', freq, freq * 1.01, 0.14, 0.18);
      tone('sine', freq * 2, freq * 2, 0.08, 0.05, 0.03);
    },
    gong() {
      if (canPlay()) {
        tone('sine', 196, 190, 1.2, 0.3);
        tone('triangle', 392, 386, 0.9, 0.12, 0.01);
        tone('sine', 587, 580, 0.6, 0.06, 0.02);
      }
    },
    whoosh() {
      if (canPlay()) {
        hiss(0.45, 700, 0.5, 0.4, 0, 'lowpass');
        tone('sine', 120, 420, 0.4, 0.14);
      }
    },
    sputter() {
      if (canPlay())
        for (let i = 0; i < 3; i++) hiss(0.06, 600 - i * 120, 1, 0.25 - i * 0.06, i * 0.07);
    },
    crash() {
      if (canPlay()) {
        hiss(0.5, 320, 0.7, 0.55, 0, 'lowpass');
        tone('square', 180, 50, 0.35, 0.12);
        for (let i = 0; i < 4; i++)
          hiss(0.06, randomBetween(1800, 3400), 1.2, 0.35, 0.04 + i * 0.035);
      }
    },
    fanfare() {
      if (canPlay())
        [523, 659, 784, 1047].forEach((freq, i) =>
          tone('triangle', freq, freq * 1.01, i === 3 ? 0.4 : 0.14, 0.2, i * 0.09),
        );
    },
    tone(...args) {
      if (canPlay()) tone(...args);
    },
    hiss(...args) {
      if (canPlay()) hiss(...args);
    },
    charge() {
      if (!canPlay()) return () => {};
      const t = audioCtx.currentTime;
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(180, t);
      osc.frequency.exponentialRampToValueAtTime(950, t + 1.5);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(0.12, t + 0.15);
      osc.connect(gain);
      gain.connect(masterGain);
      osc.start(t);
      return () => {
        const time = audioCtx.currentTime;
        gain.gain.cancelScheduledValues(time);
        gain.gain.setValueAtTime(gain.gain.value, time);
        gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.06);
        osc.stop(time + 0.08);
      };
    },
  };
})();
