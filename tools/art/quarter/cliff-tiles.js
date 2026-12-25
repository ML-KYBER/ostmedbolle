export default env => {
  const {
    fissures,
    seeded,
    soft,
    TILE,
    DEPTH,
    ROCK,
    stratum,
    seam,
    DEEP_AT,
    DEEP,
    FLOOR_AT,
    FLOOR,
    facets,
    hatch,
    edgeLight,
    dark,
    line,
    INK,
    dot,
    EDGE,
    pebble,
    lit,
  } = env;

  const tiles = [
    {
      seed: 811,
      cracks: [
        [118, 4, 0, 1],
        [330, 2, 0, -1],
        [520, 7, 3, 1],
        [668, 3, 0, -1],
      ],
      blocks: [
        [30, 70, 24],
        [150, 120, 31],
        [352, 96, 22],
        [560, 84, 28],
      ],
      pebbles: [
        [236, 9, 5],
        [440, 7, 4],
        [600, 10, 5.5],
      ],
      grit: [
        [84, 34],
        [388, 62],
        [574, 28],
        [694, 76],
      ],
    },
    {
      seed: 853,
      cracks: [
        [70, 7, 2, 1],
        [228, 4, 0, -1],
        [362, 8, 4, 1],
        [500, 2, 0, 1],
        [660, 5, 2, -1],
      ],
      blocks: [
        [96, 100, 26],
        [250, 76, 20],
        [392, 88, 30],
        [530, 104, 23],
      ],
      pebbles: [
        [150, 8, 4.5],
        [300, 10, 5.5],
        [580, 7, 4],
      ],
      grit: [
        [40, 70],
        [262, 40],
        [448, 30],
        [610, 84],
      ],
    },
  ].map(({ seed, cracks, blocks, pebbles, grit }) => {
    const paths = fissures(cracks, seeded(seed));
    return {
      base: () => {
        const random = seeded(seed + 7);
        return (
          soft(`M-1,0H${TILE + 1}V${DEPTH}H-1Z`, ROCK) +
          stratum(seam(0, TILE, DEEP_AT, random, 12), DEEP) +
          stratum(seam(0, TILE, FLOOR_AT, random, 10), FLOOR) +
          facets(blocks, random) +
          hatch(0, TILE, random, 12) +
          grit.map(([x, y]) => dot(x, y, 2.1, EDGE, { opacity: '.8' })).join('') +
          edgeLight(0, TILE, random) +
          dark(paths) +
          pebbles.map(([x, rx, ry]) => pebble(random, x, rx, ry)).join('') +
          line(`M-1,1.5H${TILE + 1}`, 3, INK)
        );
      },
      glow: () => lit(paths),
    };
  });

  return { tiles };
};
