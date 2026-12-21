'use strict';
const shared = require('./parts.js');
const own = require('./parts-a.js');

const WALL = '#2A3765';
const DOME = '#1B2446';
const STONE = '#F3E2C6';
const COPPER = '#7CC2A6';
const SHADE = '#0F1626';
const LIGHT = '#9AA8C8';
const WEAR = '#8A4B00';
const DARK = '#120E1C';
const CAT = '#3A2A20';
const RADIUS = 148;
const SLIT_TURN = (12 * Math.PI) / 180;
const SLIT_HALF = 28;
const AIM = (52 * Math.PI) / 180;

const draw = (kit, r, top) => {
  const {
    INK,
    CREAM,
    CHEESE,
    ORANGE,
    SKY,
    PINK,
    num,
    box,
    drawn,
    curve,
    wobble,
    oval,
    shape,
    soft,
    line,
    dot,
    ring,
    sparkle,
    snowCap,
    piece,
    wall,
    cornice,
    windowFrame,
    door,
    board,
    sign,
    lights,
    planet,
    facadeStars,
  } = kit;
  const { GLASS, rect, arch, tint, marks, upperWindow } = shared(kit);
  const { bowBand, tube, hoop, pane } = own(kit);
  const ground = top + 400;
  const attic = top - 32;
  const drumTop = top - 96;
  const cy = drumTop - 12;
  const wingTop = top + 190;
  const wallFill = `var(--mur, ${WALL})`;
  const stoneFill = `var(--mur-to, ${STONE})`;
  const domeFill = `var(--tag, ${DOME})`;

  const arc = (from, to, radius, count) =>
    Array.from({ length: count + 1 }, (_, i) => {
      const t = ((from + ((to - from) * i) / count) * Math.PI) / 180;
      return [160 + radius * Math.cos(t), cy - radius * Math.sin(t)];
    });

  const rib = reach => {
    const rx = RADIUS * Math.sin((reach * Math.PI) / 180);
    return rx
      ? `M${num(160 + rx * 0.99)},${num(cy - 14)}A${num(Math.abs(rx))},${RADIUS} 0 0 ${rx > 0 ? 0 : 1} 160,${num(cy - RADIUS + 3)}`
      : `M160,${num(cy - 18)}V${num(cy - RADIUS + 3)}`;
  };

  const dome =
    shape(
      curve(
        wobble(
          [...arc(180, 0, RADIUS, 28), [160 + RADIUS, cy + 8], [160 - RADIUS, cy + 8]],
          r,
          1.3,
        ),
      ),
      domeFill,
      3.6,
    ) +
    tint(
      `M160,${num(cy - RADIUS + 2)}A${RADIUS - 2},${RADIUS - 2} 0 0 1 ${160 + RADIUS - 2},${num(cy - 8)}H${num(160 + RADIUS * 0.7)}A${num(RADIUS * 0.7)},${RADIUS - 2} 0 0 0 160,${num(cy - RADIUS + 2)}Z`,
      SHADE,
      0.34,
    ) +
    marks([-76, -58, -39, -20, 20, 39, 58, 76].map(rib).join(''), CHEESE, 0.8, 2.6) +
    snowCap([...arc(152, 108, RADIUS + 5, 5), ...arc(108, 152, RADIUS - 9, 5)], r) +
    shape(bowBand(12, 308, cy - 10, cy + 2, 6, r, 0.8), COPPER, 2.8) +
    shape(bowBand(4, 316, cy, cy + 13, 6, r, 0.9), stoneFill, 3.2) +
    snowCap(
      [
        [2, cy - 5],
        [34, cy - 8],
        [34, cy + 1],
        [2, cy + 4],
      ],
      r,
    );

  const cat = (x, y) =>
    soft(
      `M${num(x - 9)},${num(y)}Q${num(x - 10)},${num(y - 14)} ${num(x - 2)},${num(y - 16)}L${num(x - 3)},${num(y - 25)}L${num(x + 1.5)},${num(y - 21)}L${num(x + 5)},${num(y - 21)}L${num(x + 8.5)},${num(y - 25.5)}L${num(x + 9)},${num(y - 16)}Q${num(x + 11)},${num(y - 8)} ${num(x + 9)},${num(y)}Z`,
      CAT,
    ) +
    line(
      `M${num(x - 8)},${num(y - 2)}Q${num(x - 16)},${num(y - 3)} ${num(x - 14)},${num(y - 12)}`,
      3,
      CAT,
    );

  const porthole = (x, rx) =>
    soft(curve(wobble(oval(x, top - 62, rx + 5, 18, 14), r, 0.6)), stoneFill) +
    pane(x, top - 62, rx, 13, GLASS) +
    line(`M${x},${num(top - 75)}v26M${x - rx},${num(top - 62)}h${rx * 2}`, 2);

  const drum =
    shape(box(14, drumTop - 4, 306, attic + 6, r, 30, 1.2), wallFill, 3.4) +
    tint(rect(262, drumTop, 304.5, attic), SHADE, 0.32) +
    porthole(42, 6.5) +
    porthole(94, 9.5) +
    porthole(226, 9.5) +
    porthole(278, 6.5) +
    upperWindow(r, 138, top - 89, 44, 47, {
      arched: true,
      surround: stoneFill,
      life: cat(171, top - 43),
    });

  const atticBand =
    shape(box(10, attic, 310, top - 2, r, 30, 1), stoneFill, 3.2) +
    marks(
      [26, 48, 70, 92, 114, 136, 184, 206, 228, 250, 272, 294]
        .map(x => `M${x},${num(attic + 9)}v13`)
        .join(''),
      WEAR,
      0.4,
      2.2,
    ) +
    ring(160, attic + 15, 8, CHEESE, 2.6) +
    shape(box(4, attic - 7, 316, attic + 3, r, 30, 0.8), stoneFill, 2.8);

  const wing = side => {
    const x1 = side < 0 ? -52 : 306,
      x2 = side < 0 ? 14 : 372,
      cx = (x1 + x2) / 2;
    return (
      shape(box(x1, wingTop, x2, ground, r, 40, 1.4), wallFill, 3.4) +
      (side > 0 ? tint(rect(x1 + 1.5, wingTop + 10, x2 - 1.5, ground - 26), SHADE, 0.16) : '') +
      tint(rect(x1 + 1.5, wingTop + 9, x2 - 1.5, wingTop + 19), SHADE, 0.3) +
      shape(box(x1 - 3, ground - 26, x2 + 3, ground, r, 26, 1), stoneFill, 3) +
      marks(
        `M${num(cx - 12)},${num(ground - 24)}v9M${num(cx + 10)},${num(ground - 13)}v10M${num(x1)},${num(ground - 14)}H${num(x2)}`,
        WEAR,
        0.36,
        2.2,
      ) +
      shape(box(x1 - 1, wingTop - 13, x2 + 1, wingTop - 2, r, 22, 0.8), COPPER, 2.6) +
      shape(box(x1 - 5, wingTop - 4, x2 + 5, wingTop + 9, r, 22, 0.8), stoneFill, 2.8) +
      soft(arch(cx - 19, top + 238, 38, 96), stoneFill) +
      shape(arch(cx - 14, top + 243, 28, 86), GLASS, 3) +
      line(
        `M${num(cx)},${num(top + 244)}V${num(top + 329)}M${num(cx - 14)},${num(top + 257)}h28M${num(cx - 14)},${num(top + 293)}h28`,
        2.2,
      ) +
      line(`M${num(cx - 8)},${num(top + 263)}v18`, 2.2, '#FFFFFF', { opacity: '.6' }) +
      shape(box(cx - 20, top + 329, cx + 20, top + 337, r, 16, 0.6), stoneFill, 2.6) +
      shape(box(cx - 11, wingTop - 31, cx + 11, wingTop - 11, r, 12, 0.6), stoneFill, 2.6)
    );
  };

  const armillary = (() => {
    const x = 339,
      y = wingTop - 71;
    return (
      line(`M${x},${num(wingTop - 31)}V${num(y + 28)}`, 4.6) +
      line(`M${x - 9},${num(wingTop - 32)}h18`, 3.4) +
      hoop(x, y, 28, 28, CHEESE) +
      line(`M${num(x + 11.4)},${num(y + 35)}L${num(x - 11.4)},${num(y - 35)}`, 3) +
      hoop(x, y, 28, 9, CHEESE, -18) +
      ring(x, y, 6.5, ORANGE, 2.4) +
      dot(x - 11.4, y - 35, 3.6, INK)
    );
  })();

  const sun = [-19, wingTop - 73];
  const planets = [
    [19, 205, 5.4, ORANGE],
    [32, 332, 7.2, SKY],
    [32, 98, 5.6, PINK],
  ].map(([reach, turn, size, colour]) => [
    sun[0] + reach * Math.cos((turn * Math.PI) / 180),
    sun[1] - reach * Math.sin((turn * Math.PI) / 180),
    size,
    colour,
  ]);
  const orrery =
    line(`M${sun[0]},${num(wingTop - 31)}V${num(sun[1] + 32)}`, 4.6) +
    line(`M${sun[0] - 9},${num(wingTop - 32)}h18`, 3.4) +
    dot(sun[0], sun[1], 32, domeFill) +
    hoop(sun[0], sun[1], 32, 32, CHEESE) +
    `<circle cx="${sun[0]}" cy="${num(sun[1])}" r="19" fill="none" stroke="${CHEESE}" stroke-width="2" opacity=".7"/>` +
    piece(
      'planeter',
      line(
        planets.map(([x, y]) => `M${sun[0]},${num(sun[1])}L${num(x)},${num(y)}`).join(''),
        2.4,
        CHEESE,
      ) +
        planets.map(([x, y, size, colour]) => ring(x, y, size, colour, 2.6)).join('') +
        ring(sun[0], sun[1], 9.5, CHEESE, 2.6),
      { o: sun },
    );

  const fieldScope =
    line(
      `M-23,${num(ground - 40)}L-40,${num(ground - 2)}M-23,${num(ground - 40)}L-7,${num(ground - 2)}M-23,${num(ground - 40)}V${num(ground - 2)}`,
      3.4,
    ) +
    tube([-41, ground - 33], [-6, ground - 56], 7, CHEESE, 2.6) +
    dot(-23, ground - 44, 3.4, INK);

  const slit = (() => {
    const edge = (offset, from, count = 9) => {
      const reach = Math.sqrt(RADIUS * RADIUS - offset * offset),
        to = Math.acos((offset * Math.tan(SLIT_TURN)) / reach);
      return Array.from({ length: count + 1 }, (_, i) => {
        const t = from + ((to - from) * i) / count;
        return [
          160 + offset * Math.cos(SLIT_TURN) + reach * Math.cos(t) * Math.sin(SLIT_TURN),
          cy - reach * Math.sin(t),
        ];
      });
    };
    const low = (9 * Math.PI) / 180,
      d = curve([
        ...edge(SLIT_HALF, low),
        ...arc(80, 100, RADIUS + 1, 2),
        ...edge(-SLIT_HALF, low).reverse(),
      ]);
    return (
      line(d, 17, 'var(--spalte-skaer, transparent)', { opacity: '.45' }) +
      soft(d, `var(--spalte, ${DARK})`) +
      soft(
        `M${num(160 + 10)},${num(cy - 25)}L${num(160 + 18)},${num(cy - 60)}H${num(160 + 34)}L${num(160 + 48)},${num(cy - 25)}Z`,
        DOME,
      ) +
      line(d, 8.8) +
      line(d, 4.4, COPPER)
    );
  })();

  const eye = [160 + 16, cy - 54];
  const scope = (() => {
    const along = [Math.cos(AIM), -Math.sin(AIM)],
      across = [-Math.sin(AIM), -Math.cos(AIM)],
      at = (s, k = 0) => [
        eye[0] + along[0] * s + across[0] * k,
        eye[1] + along[1] * s + across[1] * k,
      ],
      cut = (s, width = 14) => tube(at(s - 1.2), at(s + 1.2), width, INK, 0);
    return (
      dot(...at(-14), 13, 'var(--okular-skaer, transparent)', { opacity: '.55' }) +
      tube(at(-13), at(0), 5.6, CHEESE) +
      tube(at(0), at(104), 14, CREAM) +
      tube(at(14), at(26), 14, CHEESE, 0) +
      cut(14) +
      cut(26) +
      line(
        `M${at(40, 7).map(num)}L${at(40, 14.5).map(num)}M${at(70, 7).map(num)}L${at(70, 14.5).map(num)}`,
        2.6,
      ) +
      tube(at(32, 17), at(78, 17), 3.8, CHEESE, 2.2) +
      tube(at(104), at(144), 19, CREAM) +
      tube(at(104), at(114), 19, CHEESE, 0) +
      cut(104, 19) +
      cut(114, 19) +
      dot(...at(-14), 5, 'var(--okular, transparent)')
    );
  })();

  return (
    wing(-1) +
    wing(1) +
    drum +
    dome +
    atticBand +
    wall(r, top, WALL) +
    tint(rect(14, top + 16, 306, top + 27), SHADE, 0.3) +
    tint(rect(292, top + 27, 306, top + 374), SHADE, 0.2) +
    shape(box(12, ground - 26, 308, ground, r, 30, 1), stoneFill, 3) +
    marks(
      `M24,${num(ground - 24)}v10M221,${num(ground - 13)}v11M300,${num(ground - 24)}v10M14,${num(ground - 14)}H36M214,${num(ground - 14)}h14M292,${num(ground - 14)}h14`,
      WEAR,
      0.36,
      2.2,
    ) +
    facadeStars(top) +
    cornice(r, top, DOME) +
    windowFrame(r, top, planet(r, top)) +
    door(r, top, DOME) +
    lights(r, top) +
    board(r, top) +
    sign(r, top) +
    armillary +
    orrery +
    fieldScope +
    piece('kuppel', slit, { o: [160, cy] }) +
    piece('kikkert', scope, { o: eye }) +
    piece('glimt-1', sparkle(90, cy - 56, 7), { o: [90, cy - 56] }) +
    piece('glimt-2', sparkle(112, cy - 114, 5.5), { o: [112, cy - 114] }) +
    piece('glimt-3', sparkle(236, cy - 40, 5), { o: [236, cy - 40] }) +
    piece('glimt-4', dot(272, cy - 24, 3, CREAM), { o: [272, cy - 24] })
  );
};

module.exports = {
  id: 'galaksen',
  seed: 23,
  roof: 292,
  head: 12,
  side: 60,
  draw,
};
