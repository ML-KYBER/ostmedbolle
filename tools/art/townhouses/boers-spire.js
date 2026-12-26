export default env => {
  const {
    ridge,
    line,
    num,
    shape,
    curve,
    roofFill,
    tint,
    SEAM,
    ring,
    CHEESE,
    box,
    r,
    stoneFill,
    poly,
  } = env;

  const spire = (() => {
    const y0 = ridge - 14;
    const y1 = y0 - 92;
    const bands = 7;
    const step = (y0 - y1) / bands;
    const level = i => y0 - Math.min(i, bands) * step;
    const half = i => 2.2 + 15.6 * Math.pow(1 - Math.min(i, bands) / bands, 0.85);
    const left = [];
    const right = [];
    for (let i = 0; i <= bands; i++) {
      left.push([160 - half(i), level(i)]);
      right.unshift([160 + half(i), level(i)]);
      if (i < bands) {
        left.push([160 - half(i + 0.5) - 2.2, level(i + 0.5)]);
        right.unshift([160 + half(i + 0.5) + 2.2, level(i + 0.5)]);
      }
    }
    const twist = Array.from(
      { length: bands },
      (_, i) =>
        `M${num(160 - half(i) - 1)},${num(level(i))}L${num(160 + half(i + 1) + 1)},${num(level(i + 1))}`,
    )
      .slice(1)
      .join('');
    const strands = [0, 2, 4, 6]
      .map(k =>
        poly([
          [160 - half(k), level(k)],
          [160 + half(k + 1), level(k + 1)],
          [160 + half(k + 2), level(k + 2)],
          [160 - half(k + 1), level(k + 1)],
        ]),
      )
      .join('');
    return (
      line(`M160,${num(y1 - 6)}V${num(y1 - 20)}`, 3.2) +
      shape(curve([...left, ...right]), roofFill, 3.2) +
      tint(strands, SEAM, 0.34) +
      line(twist, 2.4) +
      ring(160, y1 - 5, 6.4, CHEESE, 2.6) +
      shape(box(144, ridge - 16, 176, ridge + 4, r, 12, 0.8), stoneFill, 3) +
      line(`M141,${num(ridge - 16)}H179`, 3.6)
    );
  })();

  return { spire };
};
