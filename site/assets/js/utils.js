export const randomBetween = (min, max) => min + Math.random() * (max - min);

export const pickRandom = items => items[(Math.random() * items.length) | 0];

export const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

export const storage = {
  get: key => {
    try {
      return localStorage.getItem(key);
    } catch (e) {
      return null;
    }
  },
  set: (key, value) => {
    try {
      localStorage.setItem(key, value);
    } catch (e) {}
  },
  remove: key => {
    try {
      localStorage.removeItem(key);
    } catch (e) {}
  },
};

export const toRgba = (color, alpha = 1) =>
  `rgba(${color[0]},${color[1]},${color[2]},${alpha.toFixed(3)})`;
