export const interpolate = (stops, at) => {
  let i = 1;
  while (i < stops.length - 1 && at > stops[i][0]) i++;
  const low = stops[i - 1];
  const high = stops[i];
  const share = Math.min(1, Math.max(0, (at - low[0]) / (high[0] - low[0])));
  return low[1] + (high[1] - low[1]) * share;
};

export const curveThrough = (stops, column) => {
  const slope = i => {
    const before = stops[Math.max(0, i - 1)];
    const after = stops[Math.min(stops.length - 1, i + 1)];
    return (after[column] - before[column]) / (after[0] - before[0]);
  };
  return where => {
    let i = 0;
    while (i < stops.length - 2 && where > stops[i + 1][0]) i++;
    const from = stops[i];
    const to = stops[i + 1];
    const gap = to[0] - from[0];
    const s = Math.min(1, Math.max(0, (where - from[0]) / gap));
    const s2 = s * s;
    const s3 = s2 * s;
    return (
      (2 * s3 - 3 * s2 + 1) * from[column] +
      (s3 - 2 * s2 + s) * gap * slope(i) +
      (3 * s2 - 2 * s3) * to[column] +
      (s3 - s2) * gap * slope(i + 1)
    );
  };
};
