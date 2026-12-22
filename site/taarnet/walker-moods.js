const LOOK = 0.55;
const smooth = value => Math.min(1, Math.max(0, value));
const bump = (value, from, to) => Math.sin(Math.PI * smooth((value - from) / (to - from)));

export const moodFor = (index, total) => {
  if (index < 2) return 'shiver';
  if (total >= 5) return 'hop';
  if (total < 3) return 'shrug';
  return 'look';
};

const STILL_FRAMES = { look: 'op', hop: 'jubel', shrug: 'trak', shiver: 'fryser' };

const hop = (t, height, [from, to]) => {
  const u = (t - from) / (to - from);
  return {
    frame: u < 0.5 ? 'hop-op' : 'hop-ned',
    dy: height * 4 * u * (1 - u),
    sy: 1 + 0.05 * Math.sin(Math.PI * u),
  };
};

const land = (frame, t, from, to, depth) => ({
  frame,
  sy: 1 - depth * bump(t, from, to),
  sx: 1 + depth * 0.6 * bump(t, from, to),
});

const moods = {
  look: t => (t < 1.4 ? { frame: 'op' } : null),
  hop: t => {
    if (t < 0.55) return { frame: 'op' };
    if (t < 0.68) return land('staa', t, 0.55, 0.68, 0.13);
    if (t < 1.18) return hop(t, 0.4, [0.68, 1.18]);
    if (t < 1.3) return land('jubel', t, 1.18, 1.3, 0.12);
    if (t < 1.62) return hop(t, 0.2, [1.3, 1.62]);
    if (t < 1.74) return land('jubel', t, 1.62, 1.74, 0.1);
    return t < 2.7 ? { frame: 'jubel' } : null;
  },
  shrug: t => {
    if (t < LOOK) return { frame: 'op' };
    const p = t - LOOK;
    if (p > 1.9) return null;
    return {
      frame: 'trak',
      sy: 1 - 0.06 * Math.max(0, Math.sin((2 * Math.PI * p) / 0.9)) * (p < 0.9 ? 1 : 0),
      tilt: 0.08 * Math.sin((2 * Math.PI * p) / 1.1) * (1 - p / 1.9),
    };
  },
  shiver: t => {
    if (t < LOOK) return { frame: 'op' };
    const p = t - LOOK;
    if (p > 1.3) return null;
    return { frame: 'fryser', dx: 0.012 * Math.sin(p * 80), sy: 1 + 0.012 * Math.sin(p * 53) };
  },
};

export const moodAt = (kind, t, still) => (still ? { frame: STILL_FRAMES[kind] } : moods[kind](t));
