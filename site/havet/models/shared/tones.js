export const tiers = (limits, tones) => value => {
  const tier = limits.findIndex(limit => value < limit);
  return tones[tier < 0 ? limits.length : tier];
};

export const above = (limits, tones) => value => {
  const tier = limits.findIndex(limit => value > limit);
  return tones[tier < 0 ? limits.length : tier];
};

export const byHeight = pick => (x, y) => pick(y);

export const byFacing = pick => (x, y, z, nx, ny) => pick(ny);
