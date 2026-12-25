import breakUp from './cliff-break.js';
import cliffTiles from './cliff-tiles.js';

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

export default kit => {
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

  const { tiles } = cliffTiles({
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

  const { breakup } = breakUp({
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
  });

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
