export const randomBetween = (min, max) => min + Math.random() * (max - min);

export const pickRandom = items => items[(Math.random() * items.length) | 0];

/** Mulberry32: the same row of numbers for the same seed. */
export const seededRandom = seed => {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

/** Lehmer's generator, shorter and coarser: for drawings that are laid out once. */
export const lehmerRandom = seed => {
  let state = seed;
  return () => {
    state = (state * 16807) % 2147483647;
    return state / 2147483647;
  };
};

/** FNV-1a: one whole number out of a text, the same every time. */
export const seedOf = text => {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) hash = Math.imul(hash ^ text.charCodeAt(i), 0x01000193);
  return hash;
};

/** As `seedOf`, with the bits mixed: texts that look alike get numbers far apart. */
export const hashOf = text => {
  let hash = seedOf(text);
  hash ^= hash >>> 15;
  hash = Math.imul(hash, 0x2c1b3c6d);
  hash ^= hash >>> 12;
  hash = Math.imul(hash, 0x297a2d39);
  return (hash ^ (hash >>> 15)) >>> 0;
};

/** A number around 0 after the bell curve: near more often than far. */
export const bellCurve = (random = Math.random) =>
  Math.sqrt(-2 * Math.log(random() || 1e-9)) * Math.cos(Math.PI * 2 * random());
