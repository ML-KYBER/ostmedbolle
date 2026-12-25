// The share left to go shrinks alike at every frame rate: dt in seconds, settled after about `time`.
export const ease = (dt, time) => 1 - Math.exp(-dt / time);

export const smooth = share => share * share * (3 - 2 * share);

export const smoothstep = (from, to, value) =>
  smooth(Math.min(1, Math.max(0, (value - from) / (to - from))));
