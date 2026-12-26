import own from './parts-c.js';

const WALL = '#2E7D5B';
const ROOF = '#1F5A41';
const GOLD = '#FFB43F';
const RED = '#D63A3A';
const SHADE = '#0E2A1E';
const WEAR = '#8A4B00';
const PANEL = '#FFF6E0';
const STOREY = 106;
const TOWER = 128;
const REEL = 49;
const CELL = [43, 49];
const KINDS = ['ost', 'stjerne', 'grin', 'ost', 'kig', 'stjerne', 'ost', 'grin'];

const draw = (kit, r, top) => {
  const {
    INK,
    CREAM,
    CHEESE,
    num,
    box,
    drawn,
    curve,
    star,
    shape,
    soft,
    line,
    ring,
    piece,
    cornice,
    windowFrame,
    door,
    board,
    sign,
    lights,
  } = kit;
  const {
    GLASS,
    rect,
    arch,
    disc,
    tint,
    marks,
    inked,
    bit,
    snow,
    suitPath,
    suit,
    bulbs,
    wedge,
    smallBun,
    card,
    die,
  } = own(kit);
  const ground = top + 400;
  const upper = top - STOREY;
  const towerTop = top - TOWER;
  const wallFill = `var(--mur, ${WALL})`;
  const goldFill = `var(--mur-to, ${GOLD})`;
  const roofFill = `var(--tag, ${ROOF})`;

  const mark = (kind, x, y, s, colour) =>
    `<path d="${suitPath(kind, x, y, s)}" fill="${colour}" stroke="none"/>`;

  const tower = side => {
    const x1 = side < 0 ? -48 : 308;
    const x2 = x1 + 60;
    const cx = x1 + 30;
    return (
      line(`M${cx},${num(towerTop - 62)}V${num(towerTop - 76)}`, 3) +
      shape(
        `M${cx - 25},${num(towerTop - 14)}C${cx - 33},${num(towerTop - 40)} ${cx - 9},${num(towerTop - 46)} ${cx},${num(towerTop - 62)}C${cx + 9},${num(towerTop - 46)} ${cx + 33},${num(towerTop - 40)} ${cx + 25},${num(towerTop - 14)}Z`,
        roofFill,
        3.2,
      ) +
      marks(
        `M${cx - 11},${num(towerTop - 17)}Q${cx - 13},${num(towerTop - 38)} ${cx - 2},${num(towerTop - 52)}M${cx + 11},${num(towerTop - 17)}Q${cx + 13},${num(towerTop - 38)} ${cx + 2},${num(towerTop - 52)}`,
        CHEESE,
        0.8,
        2.4,
      ) +
      ring(cx, towerTop - 63, 5.4, CHEESE, 2.6) +
      shape(rect(cx - 21, towerTop - 16, cx + 21, towerTop - 3), goldFill, 2.8) +
      shape(box(x1, towerTop, x2, ground, r, 46, 1.4), wallFill, 3.4) +
      (side > 0 ? tint(rect(x2 - 13, towerTop + 9, x2 - 1.5, ground - 1.5), SHADE, 0.2) : '') +
      tint(rect(x1 + 1.5, towerTop + 9, x2 - 1.5, towerTop + 19), SHADE, 0.25) +
      tint(rect(x1 + 1.5, ground - 22, x2 - 1.5, ground - 1.5), SHADE, 0.3) +
      soft(rect(x1 + 1.5, top - 6, x2 - 1.5, top + 8), goldFill) +
      soft(rect(x1 + 1.5, top + 190, x2 - 1.5, top + 200), goldFill) +
      marks(
        `M${x1 + 2},${num(top + 8)}H${x2 - 2}M${x1 + 2},${num(top + 200)}H${x2 - 2}`,
        WEAR,
        0.4,
        2,
      ) +
      shape(box(x1 - 5, towerTop - 5, x2 + 5, towerTop + 9, r, 24, 0.8), goldFill, 2.8) +
      snow(x1 - 6, x2 + 6, towerTop - 6) +
      soft(disc(cx, top - 64, 21.5), goldFill) +
      ring(cx, top - 64, 16.5, GLASS, 2.8) +
      suit('kloer', cx, top - 64.5, 10.5, INK) +
      soft(arch(cx - 15, top + 50, 30, 124), goldFill) +
      shape(arch(cx - 10.5, top + 55, 21, 115), GLASS, 2.8) +
      line(`M${cx - 10.5},${num(top + 92)}h21M${cx - 10.5},${num(top + 131)}h21`, 2.2) +
      line(`M${cx - 5},${num(top + 100)}v20`, 2.2, '#FFFFFF', { opacity: '.6' }) +
      soft(arch(cx - 24, top + 218, 48, 162), goldFill) +
      shape(arch(cx - 19, top + 223, 38, 155), GLASS, 3) +
      line(`M${cx - 12},${num(top + 246)}v24`, 2.2, '#FFFFFF', { opacity: '.6' }) +
      shape(rect(cx - 11, top + 346, cx + 11, top + 378), goldFill, 2.6) +
      (side < 0
        ? die(cx, top + 329, 30, -9)
        : card(cx, top + 316, 29, 42, 7, mark('spar', cx, top + 316, 9, INK)))
    );
  };

  const joints = marks(
    [
      [-42, 20],
      [-14, 34],
      [-40, 214],
      [-12, 206],
      [314, 26],
      [340, 38],
      [316, 212],
      [344, 204],
      [-42, -26],
      [342, -30],
    ]
      .map(([x, y]) => `M${x},${num(top + y)}h18`)
      .join('') +
      [
        [36, 124],
        [222, 176],
        [38, 296],
        [262, 142],
        [40, -24],
        [262, -30],
        [124, -18],
      ]
        .map(([x, y]) => `M${x},${num(top + y)}h16`)
        .join(''),
    SHADE,
    0.42,
    2.2,
  );

  const reelY = upper - 77.4;
  const reelX = [71, 133, 195];
  const face = kind => {
    if (kind === 'ost') return wedge(21.5, 39, 0.96);
    if (kind === 'stjerne')
      return bit('M21.5,11L25,22.5L36.5,26L25,29.5L21.5,41L18,29.5L6.5,26L18,22.5Z', CHEESE, 2.2);
    return smallBun(21.5, 40, kind);
  };
  const shine = offsets =>
    line(offsets.map(y => `M5,${y + 6}v13`).join(''), 2.2, '#FFFFFF', { opacity: '.8' });
  const rest = ['smil', 'ost', 'smil'];
  const reels = reelX
    .map(
      (x, i) =>
        shape(rect(x, reelY, x + REEL + 5, reelY + (REEL * CELL[1]) / CELL[0] + 5), GLASS, 3.2) +
        inked(
          shine([0]) + face(rest[i]),
          `translate(${x + 2.5} ${num(reelY + 2.5)}) scale(${num((REEL / CELL[0]) * 100) / 100})`,
        ) +
        piece(
          `rulle-${i + 1}`,
          soft(rect(0, 0, CELL[0], CELL[1] * 9), GLASS) +
            shine([0, 1, 2, 3, 4, 5, 6, 7, 8].map(k => k * CELL[1])) +
            inked(
              [...KINDS.slice(i * 3), ...KINDS.slice(0, i * 3), rest[i]]
                .map(
                  (kind, k) => `<g transform="translate(0 ${CELL[1] * (8 - k)})">${face(kind)}</g>`,
                )
                .join(''),
            ),
          { w: CELL[0], h: CELL[1] * 9, at: [x + 2.5, reelY + 2.5] },
        ),
    )
    .join('');

  const signBulbs = [
    ...Array.from({ length: 9 }, (_, i) => [62 + i * 24.5, upper - 82.6]),
    ...[-65, -47, -29].map(y => [260.4, upper + y]),
    ...Array.from({ length: 9 }, (_, i) => [258 - i * 24.5, upper - 11.4]),
    ...[-29, -47, -65].map(y => [59.6, upper + y]),
  ];

  const parapet =
    shape(
      drawn(
        [
          [18, upper + 2],
          [18, upper - 24],
          [40, upper - 26],
          [46, upper - 93],
          [274, upper - 93],
          [280, upper - 26],
          [302, upper - 24],
          [302, upper + 2],
        ],
        r,
        24,
        1.2,
      ),
      roofFill,
      3.4,
    ) +
    ring(29, upper - 32, 6.5, CHEESE, 2.6) +
    ring(291, upper - 32, 6.5, CHEESE, 2.6) +
    shape(curve(star(160, upper - 101, 14, 6, 5)), CHEESE, 2.6) +
    line(rect(54, upper - 88, 266, upper - 6), 15, 'var(--skilt-skaer, transparent)', {
      opacity: '.45',
    }) +
    shape(box(54, upper - 88, 266, upper - 6, r, 30, 0.9), RED, 3.2) +
    soft(rect(66, upper - 76, 254, upper - 18), `var(--skilt, ${PANEL})`) +
    snow(50, 270, upper - 93) +
    reels +
    bulbs(signBulbs);

  const upperWindows = [
    [67, 'hjerter', RED],
    [160, 'spar', INK],
    [253, 'ruder', RED],
  ]
    .map(
      ([cx, kind, colour]) =>
        shape(arch(cx - 23, top - 96, 46, 76), GLASS, 3) +
        suit(kind, cx, top - 56, 17, colour) +
        line(`M${cx - 16},${num(top - 70)}v20`, 2.2, '#FFFFFF', { opacity: '.6' }) +
        shape(rect(cx - 29, top - 20, cx + 29, top - 13), goldFill, 2.6),
    )
    .join('');

  const body =
    shape(box(12, upper, 308, ground, r, 46, 1.8), wallFill, 3.6) +
    tint(rect(13.5, upper + 10, 306.5, upper + 21), SHADE, 0.25) +
    tint(rect(13.5, top + 16, 306.5, top + 27), SHADE, 0.25) +
    tint(rect(13.5, ground - 22, 306.5, ground - 1.5), SHADE, 0.3) +
    shape(box(14, upper + 10, 30, ground, r, 88, 1), goldFill, 3) +
    shape(box(290, upper + 10, 306, ground, r, 88, 1), goldFill, 3) +
    shape(rect(106, upper + 10, 118, top - 8), goldFill, 2.6) +
    shape(rect(202, upper + 10, 214, top - 8), goldFill, 2.6) +
    upperWindows +
    shape(box(4, upper - 8, 316, upper + 10, r, 30, 1.2), roofFill, 3.4) +
    marks(
      [22, 60, 98, 136, 184, 222, 260, 298].map(x => `M${x},${num(upper - 3)}v8`).join(''),
      CHEESE,
      0.8,
      2.4,
    );

  const windowProps =
    soft(rect(40, top + 250, 210, top + 284), WALL, { opacity: '.9' }) +
    card(124, top + 218, 44, 64, -8, mark('spar', 124, top + 218, 13, INK)) +
    card(176, top + 218, 44, 64, 28, mark('hjerter', 176, top + 218, 13, RED)) +
    card(150, top + 214, 44, 64, 14, smallBun(150, top + 229)) +
    die(74, top + 232, 38, -10) +
    die(100, top + 266, 24, 16) +
    inked(wedge(189, top + 279, 0.9));

  const shopAwning = (() => {
    const y1 = top + 110;
    const y2 = top + 150;
    const outline = `M22,${num(y1)}H226L230,${num(y2)}H18Z`;
    const band = i =>
      `M${num(22 + (i * 204) / 7)},${num(y1)}h${num(204 / 7)}L${num(18 + ((i + 1) * 212) / 7)},${num(y2)}h${num(-212 / 7)}Z`;
    const scallop = i =>
      `M${num(18 + (i * 212) / 7)},${num(y2)}a${num(106 / 7)},9 0 0 0 ${num(212 / 7)},0Z`;
    return (
      soft(outline, RED) +
      [1, 3, 5].map(i => soft(band(i), CREAM)).join('') +
      line(outline, 3.4) +
      shape([0, 2, 4, 6].map(scallop).join(''), RED, 3) +
      [1, 3, 5].map(i => shape(scallop(i), CREAM, 3)).join('')
    );
  })();

  const marquee =
    shape(`M211,${num(top + 186)}Q260,${num(top + 156)} 309,${num(top + 186)}Z`, RED, 3.2) +
    line(
      `M236,${num(top + 184)}Q240,${num(top + 174)} 247,${num(top + 168)}M284,${num(top + 184)}Q280,${num(top + 174)} 273,${num(top + 168)}`,
      2.4,
      CREAM,
      { opacity: '.8' },
    ) +
    shape(rect(208, top + 184, 312, top + 198), CHEESE, 3) +
    bulbs(
      [218, 234.8, 251.6, 268.4, 285.2, 302].map(x => [x, top + 191]),
      4.4,
    );

  const carpet =
    shape(rect(210, ground - 8, 310, ground), RED, 2.8) +
    line(`M212,${num(ground - 4)}H308`, 2, CHEESE, { opacity: '.9' }) +
    shape(`M240,${num(top + 326)}H280L298,${num(ground)}H222Z`, RED, 3) +
    line(`M240,${num(top + 346)}H280M236,${num(top + 372)}H284`, 2, CHEESE, { opacity: '.9' }) +
    [219, 301]
      .map(
        x =>
          line(`M${x},${num(ground - 38)}V${num(ground - 8)}`, 5) +
          line(`M${x},${num(ground - 38)}V${num(ground - 9)}`, 2.2, CHEESE) +
          ring(x, ground - 42, 5.4, CHEESE, 2.6),
      )
      .join('');

  return (
    tower(-1) +
    tower(1) +
    parapet +
    body +
    joints +
    cornice(r, top, ROOF) +
    windowFrame(r, top, windowProps) +
    shopAwning +
    door(r, top, RED, false) +
    marquee +
    carpet +
    lights(r, top) +
    board(r, top) +
    sign(r, top)
  );
};

export default {
  id: 'kasino',
  seed: 137,
  roof: 212,
  head: 5,
  side: 60,
  draw,
};
