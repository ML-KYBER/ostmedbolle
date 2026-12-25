export default env => {
  const {
    seeded,
    FRACTURE,
    BREAK,
    DEPTH,
    DEEP_AT,
    FLOOR_AT,
    line,
    trace,
    INK,
    soft,
    closed,
    ROCK,
    DEEP,
    FLOOR,
    facets,
    hatch,
    edgeLight,
    JOINT,
    lowFracture,
    EMBER,
    dark,
    breakPaths,
    kerbstone,
    rubble,
    SLAB,
    pebble,
  } = env;

  const breakup = () => {
    const random = seeded(863);
    const rock = [...FRACTURE, [BREAK + 1, DEPTH], [BREAK + 1, 0]];
    const deep = [
      [262, 55],
      [304, 50],
      [352, 56],
      [404, 48],
      [462, 54],
      [BREAK + 1, DEEP_AT],
      [BREAK + 1, DEPTH],
      ...FRACTURE.filter(([, y]) => y > 55).reverse(),
    ];
    const floor = [
      [259, 97],
      [312, 101],
      [362, 93],
      [424, 99],
      [472, 92],
      [BREAK + 1, FLOOR_AT],
      [BREAK + 1, DEPTH],
      ...FRACTURE.filter(([, y]) => y > 97).reverse(),
    ];
    const pocket = [
      [122, 3],
      [284, 3],
      [278, 9],
      [290, 19],
      [281, 26],
      [203, 20],
      [196, 13],
      [124, 9],
    ];
    return (
      line(
        trace([
          [46, 3],
          [52, 13],
          [43, 24],
          [54, 37],
          [47, 50],
        ]),
        1.8,
        INK,
        { opacity: '.6' },
      ) +
      line(
        trace([
          [118, 9],
          [111, 18],
          [122, 30],
          [113, 44],
          [126, 58],
          [117, 73],
          [130, 88],
          [124, 102],
        ]) +
          trace([
            [113, 44],
            [98, 51],
            [92, 65],
            [80, 72],
          ]),
        2.2,
        INK,
        { opacity: '.75' },
      ) +
      soft(closed(pocket), ROCK) +
      line(
        trace([
          [203, 20],
          [197, 34],
          [208, 48],
          [199, 63],
          [213, 78],
          [205, 95],
          [220, 110],
          [214, 127],
          [225, 150],
        ]) +
          trace([
            [208, 48],
            [228, 51],
            [243, 44],
            [262, 55],
          ]),
        2.6,
        INK,
        { opacity: '.9' },
      ) +
      soft(closed(rock), ROCK) +
      soft(closed(deep), DEEP) +
      soft(closed(floor), FLOOR) +
      facets(
        [
          [300, 80, 24],
          [420, 92, 28],
        ],
        random,
      ) +
      hatch(300, BREAK, random, 5) +
      edgeLight(296, BREAK, random) +
      line(trace(FRACTURE.filter(([, y]) => y >= 30).map(([x, y]) => [x - 3.4, y])), 2.4, JOINT) +
      line(trace(lowFracture), 10, EMBER, { opacity: '.1' }) +
      line(trace(FRACTURE), 3, INK) +
      line(trace(lowFracture), 1.4, EMBER, { opacity: '.7' }) +
      dark(breakPaths()) +
      line(
        trace([
          [122, 3],
          [124, 9],
          [196, 13],
          [203, 20],
          [281, 26],
        ]),
        2.2,
        INK,
      ) +
      kerbstone([
        [128, 4.6],
        [190, 7.4],
        [189.4, 15.6],
        [127.4, 12.8],
      ]) +
      kerbstone([
        [207, 6.4],
        [263, 12.4],
        [262, 21.4],
        [206, 15.4],
      ]) +
      kerbstone(
        [
          [297, 7],
          [344, 15.6],
          [342.4, 23.4],
          [295.4, 14.8],
        ],
        2.6,
      ) +
      kerbstone(
        [
          [357, 15.6],
          [390, 7.6],
          [392, 15.4],
          [359, 23.4],
        ],
        2.6,
      ) +
      kerbstone(
        [
          [412, 9.6],
          [431, 12.4],
          [430, 19.6],
          [411, 16.8],
        ],
        2.4,
      ) +
      rubble([
        [276, 70],
        [300, 64],
        [330, 68],
        [337, 90],
        [316, 103],
        [288, 100],
        [271, 88],
      ]) +
      rubble(
        [
          [354, 78],
          [376, 74],
          [391, 85],
          [386, 104],
          [362, 108],
          [350, 95],
        ],
        4,
      ) +
      rubble(
        [
          [420, 72],
          [439, 70],
          [446, 84],
          [432, 93],
          [417, 87],
        ],
        3,
      ) +
      rubble(
        [
          [470, 101],
          [486, 100],
          [490, 111],
          [476, 117],
          [467, 110],
        ],
        3,
      ) +
      soft('M300,58l8,-2l3,6l-9,2z', SLAB) +
      soft('M402,62l6,1l-1,5l-6,-1z', SLAB) +
      pebble(random, 452, 7, 4) +
      line(`M280,1.5H${BREAK + 1}`, 3, INK)
    );
  };

  return { breakup };
};
