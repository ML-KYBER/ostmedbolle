export default env => {
  const { GABLE, shape, drawn, base, r, wallFill, snowCap } = env;

  const gable = (() => {
    const step = GABLE / 4,
      rise = k => base - GABLE + k * step,
      treads = [
        [12, 52, 3],
        [52, 92, 2],
        [92, 124, 1],
        [124, 196, 0],
        [196, 228, 1],
        [228, 268, 2],
        [268, 308, 3],
      ];
    return (
      shape(
        drawn(
          [
            [12, base + 4],
            ...treads.flatMap(([x1, x2, k]) => [
              [x1, rise(k)],
              [x2, rise(k)],
            ]),
            [308, base + 4],
          ],
          r,
          13,
          1.1,
        ),
        wallFill,
        3.6,
      ) +
      treads
        .map(([x1, x2, k]) =>
          snowCap(
            [
              [x1 - 2, rise(k) - 8],
              [x2 + 2, rise(k) - 8],
              [x2 + 2, rise(k) + 4],
              [x1 - 2, rise(k) + 4],
            ],
            r,
          ),
        )
        .join('')
    );
  })();

  return { gable };
};
