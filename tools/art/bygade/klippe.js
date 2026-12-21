'use strict';

const TILE = 720;
const DEPTH = 150;
const BREAK = 520;
const LEAD = 360;
const TAIL = 360;
const DEEP_AT = 52;
const FLOOR_AT = 96;
const ROCK = 'var(--klippe, #30283F)';
const DEEP = 'var(--klippe-dyb, #221B31)';
const FLOOR = 'var(--klippe-bund, #1C1629)';
const EDGE = 'var(--klippe-kant, #5A4B73)';
const STONE = 'var(--klippe-sten, #4A3D5C)';
const FACET = 'var(--klippe-lys, #3B3049)';
const SLAB = 'var(--fortov, #ECE2D1)';
const JOINT = 'var(--kant, #D9CBB4)';

const FRACTURE = [
  [284, 0],
  [278, 9],
  [290, 19],
  [272, 30],
  [281, 43],
  [262, 55],
  [270, 69],
  [251, 82],
  [259, 97],
  [240, 110],
  [247, 125],
  [231, 137],
  [236, 150],
];

module.exports = kit => {
  const { INK, EMBER, GLOW, num, seeded, curve, wobble, oval, shape, soft, line, dot } = kit;

  const trace = points => `M${points.map(([x, y]) => `${num(x)},${num(y)}`).join('L')}`;
  const closed = points => `${trace(points)}Z`;

  const seam = (from, to, level, random, swing) => {
    const points = [[from - 1, level]];
    let y = level;
    for (let x = from + 34 + random() * 20; x < to - 40; x += 38 + random() * 46) {
      if (random() < 0.6) y = level + (random() - 0.5) * swing;
      points.push([x, y]);
    }
    points.push([to + 1, level]);
    return points;
  };
  const stratum = (points, tone) => soft(`${trace(points)}V${DEPTH}H${num(points[0][0])}Z`, tone);

  const edgeLight = (from, to, random) => {
    let d = '';
    let ticks = '';
    for (let x = from + 5; x < to - 24;) {
      const reach = Math.min(to - 4 - x, 24 + random() * 58);
      const y = 7.4 + (random() - 0.5) * 1.4;
      d += `M${num(x)},${num(y)}L${num(x + reach)},${num(y + (random() - 0.5) * 1.6)}`;
      if (random() < 0.45)
        ticks += `M${num(x + reach - 3)},11.5l${num(-3 - random() * 3)},${num(6 + random() * 5)}`;
      x += reach + 8 + random() * 10;
    }
    return line(d, 3.6, EDGE) + line(ticks, 2, EDGE, { opacity: '.7' });
  };

  const hatch = (from, to, random, count) => {
    let dark = '';
    let pale = '';
    for (let i = 0; i < count; i++) {
      const x = from + 10 + random() * (to - from - 80);
      const y = 24 + random() * 100;
      const reach = 26 + random() * 34;
      const d = `M${num(x)},${num(y)}q${num(reach / 2)},${num(-2 - random() * 2)} ${num(reach)},${num(1 - random() * 2)}`;
      if (i % 3 === 2) pale += d;
      else dark += d;
    }
    return line(dark, 2, INK, { opacity: '.24' }) + line(pale, 1.8, EDGE, { opacity: '.5' });
  };

  const crack = (x, y, steps, random, drift) => {
    const points = [[x, y]];
    for (let i = 0; i < steps; i++) {
      const [px, py] = points[points.length - 1];
      const steep = i % 2 === 0;
      const dx = steep ? (random() < 0.3 ? -1 : 1) * (2 + random() * 4) : 9 + random() * 7;
      const dy = steep ? 9 + random() * 5 : 4 + random() * 4;
      points.push([px + dx * drift, py + dy]);
    }
    return points;
  };
  const fissures = (list, random) =>
    list.flatMap(([x, steps, fork, drift = 1]) => {
      const main = crack(x, 3, steps, random, drift);
      return fork ? [main, crack(...main[fork], steps > 5 ? 3 : 2, random, -drift)] : [main];
    });
  const dark = paths => {
    const d = paths.map(trace).join('');
    return (
      line(d, 12, EMBER, { opacity: '.1' }) +
      line(d, 3.2, INK, { opacity: '.8' }) +
      line(d, 1.4, EMBER, { opacity: '.75' })
    );
  };
  const lit = paths => {
    const d = paths.map(trace).join('');
    const sparks = paths
      .map(points => points[points.length - 1])
      .map(([x, y]) => dot(x, y, 1.7, GLOW))
      .join('');
    return line(d, 6, EMBER, { opacity: '.28' }) + line(d, 2, GLOW) + sparks;
  };

  const facets = (list, random) =>
    list
      .map(([x, reach, depth]) => {
        const left = 6 + random() * 8;
        const right = 8 + random() * 14;
        const sag = (random() - 0.5) * 8;
        const d = closed([
          [x, 3],
          [x + reach, 3],
          [x + reach - right, depth + sag],
          [x + left, depth - sag],
        ]);
        return (
          soft(d, FACET) +
          line(`M${num(x + reach)},4L${num(x + reach - right)},${num(depth + sag)}`, 2, INK, {
            opacity: '.3',
          })
        );
      })
      .join('');

  const pebble = (random, x, rx, ry) =>
    shape(curve(wobble(oval(x, 10, rx, ry, 10), random, 0.9)), STONE, 2.4) +
    line(`M${num(x - rx * 0.5)},${num(9 - ry * 0.3)}l${num(rx * 0.6)},-1`, 1.6, EDGE);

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

  const rubble = (points, depth = 4) =>
    soft(closed(points.map(([x, y]) => [x + 2, y + depth])), INK, { opacity: '.4' }) +
    shape(closed(points), STONE, 2.2) +
    line(trace(points.slice(0, 3).map(([x, y]) => [x + 2.4, y + 3])), 1.8, EDGE);
  const kerbstone = (points, depth = 0) =>
    (depth ? shape(closed(points.map(([x, y]) => [x + 1, y + depth])), JOINT, 2.2) : '') +
    shape(closed(points), SLAB, 2.2);

  const breakPaths = () => {
    const random = seeded(877);
    return [crack(470, 3, 2, random, 1)];
  };
  const lowFracture = FRACTURE.filter(([, y]) => y >= 55);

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

  const breakGlow = () => lit([FRACTURE.filter(([, y]) => y >= 69), ...breakPaths()]);

  const firstCracks = () =>
    line(
      trace([
        [64, 3],
        [70, 12],
        [62, 22],
      ]),
      1.6,
      INK,
      { opacity: '.45' },
    ) +
    line(
      trace([
        [176, 3],
        [170, 13],
        [180, 24],
        [172, 36],
        [183, 48],
      ]),
      1.8,
      INK,
      { opacity: '.55' },
    ) +
    line(
      trace([
        [292, 3],
        [300, 14],
        [290, 27],
        [302, 41],
        [294, 56],
        [306, 72],
      ]) +
        trace([
          [290, 27],
          [276, 33],
          [270, 46],
        ]),
      2,
      INK,
      { opacity: '.65' },
    ) +
    soft('M112,13.4l9,0l-4,5.4z', JOINT) +
    soft('M236,13.4l7,0l-2,4.6z', JOINT) +
    [
      [76, 26],
      [188, 54],
      [264, 50],
      [312, 78],
      [284, 38],
    ]
      .map(([x, y]) => dot(x, y, 1.5, JOINT))
      .join('');

  const leftovers = () =>
    kerbstone(
      [
        [24, 8],
        [62, 13.4],
        [60.6, 21.4],
        [22.6, 16],
      ],
      2.6,
    ) +
    rubble(
      [
        [70, 72],
        [90, 66],
        [108, 71],
        [111, 90],
        [92, 99],
        [74, 94],
      ],
      4,
    ) +
    kerbstone(
      [
        [150, 9.4],
        [170, 7.4],
        [171.4, 14.6],
        [151.4, 16.6],
      ],
      2.4,
    ) +
    rubble(
      [
        [196, 80],
        [210, 74],
        [222, 79],
        [220, 92],
        [202, 95],
      ],
      3,
    ) +
    kerbstone(
      [
        [262, 10],
        [276, 9],
        [277, 15.6],
        [263, 16.6],
      ],
      2,
    ) +
    soft('M132,60l7,-1l2,5l-8,2z', SLAB) +
    rubble(
      [
        [318, 67],
        [326, 64],
        [332, 68],
        [330, 75],
        [320, 76],
      ],
      2,
    );

  return [
    ['klippe-1', `0 0 ${TILE} ${DEPTH}`, tiles[0].base, true],
    ['klippe-2', `0 0 ${TILE} ${DEPTH}`, tiles[1].base, true],
    ['klippe-glod-1', `0 0 ${TILE} ${DEPTH}`, tiles[0].glow, false],
    ['klippe-glod-2', `0 0 ${TILE} ${DEPTH}`, tiles[1].glow, false],
    ['brud', `0 0 ${BREAK} ${DEPTH}`, breakup, true],
    ['brud-glod', `0 0 ${BREAK} ${DEPTH}`, breakGlow, false],
    ['revner', `0 0 ${LEAD} ${DEPTH}`, firstCracks, false],
    ['rester', `0 0 ${TAIL} ${DEPTH}`, leftovers, false],
  ];
};
