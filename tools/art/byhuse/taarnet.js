'use strict';
const shared = require('./parts.js');
const own = require('./parts-a.js');

const WALL = '#B9583A';
const STONE = '#F3E2C6';
const COPPER = '#7CC2A6';
const SEAM = '#1F5A41';
const SHADE = '#5A1E0A';
const WEAR = '#8A4B00';
const CRUMB = '#F0AE55';
const RADIUS = 148;
const PITCH = 80;
const TURNS = [-45, -15, 15, 45];
const LAPS = ['rampe', 'rampe-to', 'rampe-tre'];

const draw = (kit, r, top) => {
  const {
    INK,
    CREAM,
    CHEESE,
    ORANGE,
    WOOD,
    num,
    box,
    drawn,
    curve,
    wobble,
    poly,
    shape,
    soft,
    line,
    dot,
    ring,
    sparkle,
    snowCap,
    piece,
    smallBun,
    wall,
    cornice,
    windowFrame,
    door,
    board,
    sign,
    lights,
  } = kit;
  const { GLASS, rect, arch, tint, marks } = shared(kit);
  const { bowBand, bowLine, bowCourses } = own(kit);
  const ground = top + 400;
  const deck = top - 244;
  const capTop = deck - 72;
  const wallFill = `var(--mur, ${WALL})`;
  const stoneFill = `var(--mur-to, ${STONE})`;
  const roofFill = `var(--tag, ${COPPER})`;
  const bow = y => 2 + (6 * (top - y)) / 244;
  const rad = turn => (turn * Math.PI) / 180;
  const rampAt = (turn, lap) => [
    160 + RADIUS * Math.sin(rad(turn)),
    top - 28 - (PITCH * (turn + 90)) / 360 - PITCH * lap,
  ];

  const shaft =
    shape(box(12, deck - 14, 308, top + 6, r, 40, 1.6), wallFill, 3.6) +
    tint(rect(13.6, deck, 28, top - 6), '#FFFFFF', 0.1) +
    tint(rect(266, deck, 306.4, top - 6), SHADE, 0.14) +
    tint(rect(288, deck, 306.4, top - 6), SHADE, 0.13) +
    marks(
      bowCourses(
        34,
        262,
        [-16, -36, -56, -76, -96, -116, -136, -156, -176, -196, -216, -236].map(y => [
          top + y,
          bow(top + y),
        ]),
        r,
        0.24,
        12,
        22,
      ),
      SHADE,
      0.45,
      2.2,
    );

  const ledge = lap => {
    const edge = shift =>
      Array.from({ length: 13 }, (_, i) => {
        const [x, y] = rampAt(-90 + i * 15, lap);
        return [Math.max(14, Math.min(306, x)), y + shift];
      });
    return shape(curve([...edge(19), ...edge(25.5).reverse()]), stoneFill, 2.4);
  };

  const rampWindow = (turn, lap) => {
    const [x, y] = rampAt(turn, lap),
      w = 30 * Math.cos(rad(turn)),
      x1 = x - w / 2;
    return (
      soft(arch(x1 - 7, y - 22, w + 14, 40), 'var(--rampe-skaer, transparent)', {
        opacity: '.4',
      }) +
      soft(arch(x1 - 4, y - 19, w + 8, 34), stoneFill) +
      shape(arch(x1, y - 15, w, 30), `var(--${LAPS[lap]}, #DDEFF8)`, 3) +
      line(`M${num(x1 + 5.5)},${num(y - 4)}v11`, 2.2, '#FFFFFF', { opacity: '.6' }) +
      shape(box(x1 - 5, y + 15, x1 + w + 5, y + 21, r, 16, 0.6), stoneFill, 2.4)
    );
  };

  const start = rampAt(TURNS[3], 2);
  const roller = (() => {
    const [x, y] = [start[0], start[1] + 5.5];
    return (
      shape(
        poly([
          [x + 4, y - 2],
          [x + 13, y + 1],
          [x + 5, y + 4],
        ]),
        CHEESE,
        2,
      ) +
      ring(x, y, 9, CRUMB, 2.6) +
      line(`M${num(x - 8)},${num(y + 1)}H${num(x + 8)}`, 2.2)
    );
  })();

  const cap =
    shape(box(116, capTop, 204, deck - 12, r, 20, 1), wallFill, 3.4) +
    tint(rect(186, capTop + 2, 202.5, deck - 14), SHADE, 0.22) +
    shape(arch(149, capTop + 9, 22, 44), GLASS, 2.8) +
    line(`M160,${num(capTop + 10)}V${num(capTop + 50)}`, 2.2) +
    shape(
      drawn(
        [
          [103, capTop + 4],
          [160, capTop - 40],
          [217, capTop + 4],
        ],
        r,
        14,
        1,
      ),
      roofFill,
      3.4,
    ) +
    marks(
      `M160,${num(capTop - 34)}L140,${num(capTop + 1)}M160,${num(capTop - 34)}L180,${num(capTop + 1)}`,
      SEAM,
      0.5,
      2.2,
    ) +
    snowCap(
      [
        [108, capTop - 6],
        [160, capTop - 46],
        [168, capTop - 40],
        [160, capTop - 32],
        [120, capTop - 1],
      ],
      r,
    ) +
    line(`M160,${num(capTop - 44)}V10`, 3) +
    ring(160, capTop - 42, 5.5, CHEESE, 2.4) +
    piece(
      'flag',
      shape(
        drawn(
          [
            [161, 11],
            [198, 20],
            [161, 30],
          ],
          r,
          9,
          0.9,
        ),
        ORANGE,
        2.6,
      ) + dot(171, 20, 3.4, CHEESE),
      { o: [160, 20] },
    );

  const rail = (() => {
    const foot = x => deck - 16 - 8 * (1 - ((x - 160) / 158) ** 2),
      cross = Array.from({ length: 12 }, (_, i) => {
        const x = 10 + i * 25;
        return `M${x},${num(foot(x))}L${x + 25},${num(foot(x + 25) - 27)}M${x},${num(foot(x) - 27)}L${x + 25},${num(foot(x + 25))}`;
      }).join('');
    return (
      shape(bowBand(2, 318, deck - 16, deck, 8, r, 0.9), stoneFill, 3.2) +
      marks(
        Array.from({ length: 13 }, (_, i) => {
          const x = 16 + i * 24;
          return `M${x},${num(foot(x) + 10)}v5`;
        }).join(''),
        WEAR,
        0.4,
        2.2,
      ) +
      line(cross, 2.2) +
      line(
        `${bowLine(6, 314, deck - 44, 8)}M8,${num(deck - 43)}V${num(deck - 14)}M312,${num(deck - 43)}V${num(deck - 14)}M85,${num(foot(85) - 28)}V${num(foot(85))}M235,${num(foot(235) - 28)}V${num(foot(235))}`,
        3.6,
      ) +
      ring(160, deck - 38, 10.5, CHEESE, 2.6) +
      dot(160, deck - 38, 3.2, INK) +
      snowCap(
        [
          [4, deck - 20],
          [42, deck - 23],
          [42, deck - 15],
          [4, deck - 12],
        ],
        r,
      )
    );
  })();

  const model = (() => {
    const x = 125,
      base = top + 284;
    return (
      shape(box(x - 24, base - 96, x + 24, base, r, 20, 0.8), WALL, 2.8) +
      [0, 1, 2]
        .flatMap(row => [0, 1].map(col => [x - 11 + col * 22, base - 8 - row * 28]))
        .map(
          ([nx, ny]) =>
            shape(arch(nx - 8, ny - 21, 16, 21), CREAM, 2) + ring(nx, ny - 5, 4.8, CRUMB, 2),
        )
        .join('') +
      shape(box(x - 15, base - 118, x + 15, base - 102, r, 12, 0.6), WALL, 2.4) +
      shape(
        poly([
          [x - 19, base - 117],
          [x, base - 130],
          [x + 19, base - 117],
        ]),
        COPPER,
        2.4,
      ) +
      shape(box(x - 31, base - 105, x + 31, base - 95, r, 14, 0.6), STONE, 2.6) +
      line(
        `M${x - 29},${num(base - 113)}H${x - 17}M${x + 17},${num(base - 113)}H${x + 29}M${x - 29},${num(base - 113)}v8M${x + 29},${num(base - 113)}v8M${x - 22},${num(base - 113)}v8M${x + 22},${num(base - 113)}v8`,
        2,
      ) +
      smallBun(r, 186, base, 34) +
      sparkle(66, top + 190, 6) +
      sparkle(186, top + 196, 5)
    );
  })();

  return (
    shaft +
    ledge(0) +
    ledge(1) +
    ledge(2) +
    [0, 1, 2].flatMap(lap => TURNS.map(turn => rampWindow(turn, lap))).join('') +
    cap +
    rail +
    wall(r, top, WALL) +
    tint(rect(14, top + 16, 306, top + 27), SHADE, 0.2) +
    tint(rect(292, top + 27, 306, ground - 26), SHADE, 0.2) +
    shape(box(12, ground - 26, 308, ground, r, 30, 1), stoneFill, 3) +
    marks(
      `M24,${num(ground - 24)}v10M221,${num(ground - 13)}v11M300,${num(ground - 24)}v10M14,${num(ground - 14)}H36M214,${num(ground - 14)}h14M292,${num(ground - 14)}h14`,
      WEAR,
      0.36,
      2.2,
    ) +
    cornice(r, top, STONE, 'mur-to') +
    windowFrame(r, top, model) +
    door(r, top, WOOD) +
    lights(r, top) +
    board(r, top) +
    sign(r, top) +
    piece('bolle', roller, { o: [start[0], start[1] + 5.5] })
  );
};

module.exports = {
  id: 'taarnet',
  seed: 67,
  roof: 392,
  head: 8,
  draw,
};
