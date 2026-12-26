import cardsAndMusic from './cards-and-music.js';

const WALL = '#5B4B8A';
const TRIM = '#8F6BBF';
const ROOF = '#3A2C5E';
const CABINET = '#2B2342';
const CONE = '#4A3F6B';
const SHADE = '#1B1330';
const BRASS = '#E89A1E';
const WEAR = '#8A4B00';
const SPRING = 64;
const RISE = 106;
const PYLON = 48;
const HUB = 84;

const draw = (kit, r, top) => {
  const {
    INK,
    CREAM,
    PAPER,
    CHEESE,
    ORANGE,
    SKY,
    PINK,
    WOOD,
    num,
    box,
    curve,
    shape,
    soft,
    line,
    dot,
    ring,
    piece,
    cornice,
    windowFrame,
    door,
    board,
    lights,
    mirrorBall,
    tekWindow,
    vinylDisc,
    beam,
    GLASS,
    SILL,
    rect,
    arch,
    tint,
  } = kit;
  const { disc, marks, inked, bit, vault, vaultPath, snow, note } = cardsAndMusic(kit);
  const ground = top + 400;
  const spring = top - SPRING;
  const pylonTop = top + PYLON;
  const hub = [160, top - HUB];
  const wallFill = `var(--mur, ${WALL})`;
  const trimFill = `var(--mur-to, ${TRIM})`;
  const neon = `var(--neon, ${PINK})`;
  const glow = 'var(--neon-skaer, transparent)';

  const tube = (d, width = 4.6) =>
    line(d, width + 9, glow, { opacity: '.5' }) +
    line(d, width, neon) +
    line(d, 1.6, '#FFFFFF', { opacity: '.8' });

  const horn = (() => {
    const mouth = [345, top - 30];
    const along = [0.342, -0.94];
    const across = [-0.94, -0.342];
    const at = (s, k) => [
      mouth[0] + along[0] * s + across[0] * k,
      mouth[1] + along[1] * s + across[1] * k,
    ];
    const p = (s, k) => at(s, k).map(num).join(',');
    const oval = (s, rx, ry, extra) =>
      `<ellipse cx="${num(at(s, 0)[0])}" cy="${num(at(s, 0)[1])}" rx="${rx}" ry="${ry}" transform="rotate(20 ${num(at(s, 0)[0])} ${num(at(s, 0)[1])})" ${extra}/>`;
    return (
      shape(rect(311, pylonTop - 17, 329, pylonTop - 3), CHEESE, 2.8) +
      shape(
        `M${p(-70, 6)}Q${p(-26, 9)} ${p(0, 38)}L${p(0, -38)}Q${p(-26, -9)} ${p(-70, -6)}Z`,
        CHEESE,
        3.2,
      ) +
      marks(
        `M${p(-58, 0)}Q${p(-26, 2)} ${p(-9, 14)}M${p(-54, -3)}Q${p(-26, -5)} ${p(-9, -17)}`,
        WEAR,
        0.45,
        2.2,
      ) +
      oval(0, 38, 16, `fill="${CHEESE}" stroke="${INK}" stroke-width="3.2"`) +
      oval(-3, 28, 10.5, `fill="${BRASS}"`) +
      oval(-7, 11, 4.6, `fill="${WEAR}" opacity=".7"`) +
      note(360, top - 62, 17, CHEESE, false, 1.7) +
      note(334, top - 84, 14, PINK, false, 1.7)
    );
  })();

  const pipes = inked(
    [
      [-46, 66],
      [-34, 56],
      [-22, 46],
      [-10, 36],
      [2, 26],
    ]
      .map(([x, h]) => bit(rect(x, pylonTop - 3 - h, x + 10, pylonTop - 3), CHEESE, 2.6))
      .join('') +
      bit(
        [-46, -34, -22, -10, 2].map(x => `M${x + 2.6},${num(pylonTop - 14)}h4.8`).join(''),
        'none',
        2.4,
      ),
  );

  const pylon = side => {
    const x1 = side < 0 ? -50 : 306;
    const x2 = x1 + 64;
    const cx = x1 + 32;
    const name = side < 0 ? 'v' : 'h';
    return (
      shape(box(x1, pylonTop, x2, ground, r, 46, 1.4), wallFill, 3.4) +
      (side > 0 ? tint(rect(x2 - 13, pylonTop + 9, x2 - 1.5, ground - 1.5), SHADE, 0.22) : '') +
      tint(rect(x1 + 1.5, pylonTop + 8, x2 - 1.5, pylonTop + 18), SHADE, 0.25) +
      tint(rect(x1 + 1.5, top + 290, x2 - 1.5, ground - 1.5), SHADE, 0.22) +
      shape(box(x1 - 4, pylonTop - 5, x2 + 4, pylonTop + 8, r, 24, 0.8), trimFill, 2.8) +
      snow(x1 - 5, x2 + 5, pylonTop - 6) +
      shape(box(x1 + 7, pylonTop + 24, x2 - 7, pylonTop + 118, r, 18, 1), CABINET, 3) +
      piece(
        `bas-${name}`,
        ring(cx, pylonTop + 53, 19, CONE, 3) + dot(cx, pylonTop + 53, 6.5, INK),
        { o: [cx, pylonTop + 53] },
      ) +
      ring(cx, pylonTop + 97, 11, CONE, 2.6) +
      dot(cx, pylonTop + 97, 3.6, INK) +
      marks(
        `M${x1 + 4},${num(top + 182)}H${x2 - 4}M${x1 + 4},${num(top + 190)}H${x2 - 4}M${x1 + 4},${num(top + 198)}H${x2 - 4}`,
        SHADE,
        0.42,
        2.2,
      ) +
      shape(rect(cx - 21, top + 222, cx + 21, top + 302), CREAM, 2.8) +
      (side < 0
        ? note(cx - 4, top + 268, 17, PINK) +
          line(`M${cx - 13},${num(top + 284)}h26M${cx - 13},${num(top + 292)}h17`, 2.2, INK, {
            opacity: '.5',
          })
        : dot(cx, top + 252, 13, SHADE) +
          dot(cx, top + 252, 5, ORANGE) +
          line(
            `M${cx - 13},${num(top + 276)}h26M${cx - 13},${num(top + 284)}h26M${cx - 13},${num(top + 292)}h15`,
            2.2,
            INK,
            { opacity: '.5' },
          )) +
      line(`M${cx - 12},${num(top + 214)}h24`, 3.2) +
      soft(rect(cx - 8, top + 216, cx + 8, top + 220), `var(--lys, ${PAPER})`)
    );
  };

  const lampY = top - 145;
  const lamp = x =>
    shape(`M${x - 12},${num(lampY + 3)}H${x + 12}L${x + 8},${num(lampY - 15)}H${x - 8}Z`, INK, 3);
  const beams =
    piece(
      'lys-v',
      beam(62, lampY - 12, 12, 96, -36, PINK) + beam(62, lampY - 12, 9, 84, -10, SKY),
      { o: [62, lampY - 10] },
    ) +
    piece(
      'lys-h',
      beam(258, lampY - 12, 12, 96, 36, CHEESE) + beam(258, lampY - 12, 9, 84, 10, PINK),
      { o: [258, lampY - 10] },
    );

  const noteWindow = (cx, pair) =>
    soft(arch(cx - 24, top - 88, 48, 60), trimFill) +
    shape(arch(cx - 20, top - 84, 40, 56), GLASS, 3) +
    note(cx - (pair ? 0 : 5), top - 38, 17, INK, pair) +
    shape(rect(cx - 25, top - 28, cx + 25, top - 21), SILL, 2.6);

  const front =
    shape(box(12, spring - 2, 308, ground, r, 46, 1.8), wallFill, 3.6) +
    shape(vaultPath(12, 308, spring, RISE, r), trimFill, 3.6) +
    shape(vaultPath(27, 293, spring, RISE - 14, r, 16, 0.8), wallFill, 2.6) +
    soft(rect(28.5, spring - 9, 291.5, spring + 14), wallFill) +
    shape(rect(7, spring - 5, 31, spring + 7), trimFill, 2.6) +
    shape(rect(289, spring - 5, 313, spring + 7), trimFill, 2.6) +
    snow(96, 224, top - 170) +
    tube(curve(vault(19.5, 300.5, spring - 3, RISE - 9.5, r, 14, 0.6), false)) +
    lamp(62) +
    lamp(258) +
    tint(rect(294, top + 27, 306.5, top + 374), SHADE, 0.18) +
    tint(rect(13.5, top + 290, 306.5, ground - 1.5), SHADE, 0.22) +
    tint(rect(13.5, top - 14, 306.5, top - 6), SHADE, 0.22) +
    marks(
      [
        [18, 130, 12],
        [18, 138, 12],
        [222, 300, 70],
        [222, 308, 70],
        [16, -50, 12],
        [292, -50, 12],
        [16, -42, 12],
        [292, -42, 12],
      ]
        .map(([x, y, w]) => `M${x},${num(top + y)}h${w}`)
        .join(''),
      SHADE,
      0.42,
      2.2,
    ) +
    noteWindow(50, false) +
    noteWindow(270, true) +
    soft(disc(hub[0], hub[1], 70), trimFill) +
    ring(hub[0], hub[1], 64, GLASS, 3.4);

  const arm = `M${hub[0] + 52},${num(hub[1] - 44)}L${hub[0] + 27},${num(hub[1] + 12)}`;
  const record =
    piece('plade', vinylDisc(hub[0], hub[1], 57, ORANGE), { o: hub }) +
    piece(
      'pickup',
      line(arm, 6.4) +
        line(arm, 2.6, CREAM) +
        shape(`M${hub[0] + 20},${num(hub[1] + 10)}l12,5l-5,12l-12,-5Z`, CHEESE, 2.4) +
        ring(hub[0] + 52, hub[1] - 44, 7, CHEESE, 2.6),
      { o: [hub[0] + 52, hub[1] - 44] },
    );

  const nameFrame = (() => {
    const d = rect(24, top + 24, 296, top + 108);
    return (
      shape(box(16, top + 16, 304, top + 116, r, 30, 1.2), CABINET, 3.4) +
      line(d, 14, PINK, { opacity: '.3' }) +
      tube(d, 5.4) +
      shape(box(30, top + 30, 290, top + 102, r, 30, 0.8), PAPER, 2.6) +
      soft(rect(40, top + 8, 52, top + 16) + rect(268, top + 8, 280, top + 16), INK)
    );
  })();

  return (
    pylon(-1) +
    pylon(1) +
    pipes +
    front +
    cornice(r, top, ROOF) +
    line(`M10,${num(top + 4)}H310`, 4, neon, { opacity: '.9' }) +
    windowFrame(r, top, tekWindow(r, top)) +
    mirrorBall(260, top + 150, 24) +
    door(r, top, WOOD, false) +
    lights(r, top) +
    board(r, top) +
    nameFrame +
    horn +
    record +
    beams
  );
};

export default {
  id: 'tek',
  seed: 131,
  roof: 196,
  head: 4,
  side: 60,
  draw,
};
