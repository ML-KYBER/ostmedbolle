'use strict';
const shared = require('./parts.js');
const own = require('./parts-b.js');

const WALL = '#3A2A20';
const TRIM = '#5A4032';
const MORTAR = '#B98A62';
const STONE = '#F3E2C6';
const SILVER = '#C9D3DA';
const BRONZE = '#C98A5A';
const HALL = 144;
const FLAGS = 78;

const draw = (kit, r, top) => {
  const {
    INK,
    CREAM,
    CHEESE,
    ORANGE,
    ORANGE_DARK,
    SKY,
    PINK,
    num,
    box,
    drawn,
    shape,
    line,
    dot,
    ring,
    sparkle,
    piece,
    cornice,
    windowFrame,
    door,
    board,
    sign,
    lights,
  } = kit;
  const { rect, tint, marks, brickCourses, lamp, upperWindow } = shared(kit);
  const { capped, battlement, torch } = own(kit);
  const ground = top + 400;
  const eave = top - HALL;
  const crest = eave - 30;
  const wallFill = `var(--mur, ${WALL})`;
  const trimFill = `var(--tag, ${TRIM})`;
  const stoneFill = `var(--mur-to, ${STONE})`;
  const colours = [CHEESE, SKY, PINK];
  const posts = [86, 160, 234];

  const flags = posts
    .map(
      (x, i) =>
        line(`M${x},${num(crest)}V${num(crest - 46)}`, 4) +
        dot(x, crest - 47, 3.4, INK) +
        piece(
          `flag-${i + 1}`,
          shape(
            drawn(
              [
                [x, crest - 45],
                [x + 46, crest - 33],
                [x, crest - 19],
              ],
              r,
              8,
              1.2,
            ),
            colours[i],
            3,
          ),
          { o: [x, crest - 32] },
        ),
    )
    .join('');

  const merlons = [49, 86, 123, 160, 197, 234, 271];
  const hall =
    shape(box(12, eave, 308, ground, r, 44, 1.8), wallFill, 3.6) +
    tint(rect(13.5, top + 374, 306.5, ground - 1.5), INK, 0.3) +
    marks(
      brickCourses(44, eave + 22, 276, top - 22, 7, r, 0.16) +
        brickCourses(15, top + 124, 35, top + 292, 7, r, 0.7),
      MORTAR,
      0.5,
      2.2,
    ) +
    shape(battlement(merlons, 22, 6, 314, eave + 6, eave - 10, crest, r), trimFill, 3.4) +
    merlons.map(x => capped(x - 12, x + 12, crest - 6, r, 9)).join('') +
    shape(box(8, eave + 4, 312, eave + 13, r, 30, 0.7), stoneFill, 2.8) +
    tint(rect(40, eave + 14, 280, eave + 22), INK, 0.3);

  const trophy = (x, y) =>
    line(`M${num(x - 9)},${num(y - 19)}q-7,1 -4,8M${num(x + 9)},${num(y - 19)}q7,1 4,8`, 2.2) +
    shape(`M${num(x - 9)},${num(y - 23)}h18q0,13 -9,14q-9,-1 -9,-14Z`, CHEESE, 2.4) +
    line(`M${num(x)},${num(y - 9)}v6M${num(x - 6)},${num(y - 2)}h12`, 3);

  const slit = (x, y) =>
    shape(
      `M${num(x - 5)},${num(y + 52)}V${num(y + 5)}a5,5 0 0 1 10,0V${num(y + 52)}Z`,
      'var(--glas, #DDEFF8)',
      2.6,
    );

  const banners = posts
    .map((x, i) => {
      const y1 = eave + 30,
        y2 = top - 16;
      return (
        line(`M${x - 23},${num(y1)}H${x + 23}`, 3.6) +
        dot(x - 23, y1, 3.2, INK) +
        dot(x + 23, y1, 3.2, INK) +
        piece(
          `banner-${i + 1}`,
          shape(
            drawn(
              [
                [x - 18, y1 + 1],
                [x + 18, y1 + 1],
                [x + 18, y2],
                [x, y2 - 16],
                [x - 18, y2],
              ],
              r,
              18,
              0.9,
            ),
            colours[i],
            3,
          ) +
            tint(rect(x + 7, y1 + 3, x + 16.5, y2 - 9), INK, 0.13) +
            ring(x, y1 + 26, 9, CREAM, 2.4) +
            line(`M${x - 11},${num(y1 + 48)}h22M${x - 11},${num(y1 + 58)}h22`, 3, CREAM),
          { o: [x, y1] },
        )
      );
    })
    .join('');

  const turret = side => {
    const cx = side < 0 ? 5 : 315,
      foot = top + 10,
      head = eave - 30,
      step = (k, y) =>
        shape(box(cx - 27 + 9 * k, y, cx + 27 - 9 * k, y + 15, r, 16, 0.7), stoneFill, 3);
    return (
      ring(cx, top + 59, 5.5, stoneFill, 2.8) +
      step(2, top + 38) +
      step(1, top + 24) +
      step(0, foot - 1) +
      shape(box(cx - 33, head, cx + 33, foot, r, 34, 1.2), wallFill, 3.4) +
      tint(rect(cx + 17, head + 12, cx + 31.5, foot - 1.5), INK, 0.28) +
      marks(brickCourses(cx - 30, head + 76, cx + 16, foot - 8, 8, r, 0.34), MORTAR, 0.5, 2.2) +
      shape(
        battlement([cx - 27, cx, cx + 27], 20, cx - 38, cx + 38, head + 2, head - 14, head - 32, r),
        trimFill,
        3.4,
      ) +
      [cx - 27, cx, cx + 27].map(x => capped(x - 11, x + 11, head - 38, r, 9)).join('') +
      shape(box(cx - 36, head, cx + 36, head + 9, r, 20, 0.6), stoneFill, 2.8) +
      upperWindow(r, cx - 14, head + 22, 28, 44, {
        arched: true,
        surround: trimFill,
        life: side < 0 ? trophy(cx, head + 66) : lamp(cx, head + 66, 1),
      }) +
      torch(cx, foot - 46, flame => piece(`fakkel-${side < 0 ? 'v' : 'h'}`, flame))
    );
  };

  const card = (x, name) =>
    piece(
      name,
      shape(box(x - 22, top + 148, x + 22, top + 178, r, 8, 0.8), CREAM, 2.2) +
        line(`M${x - 10},${num(top + 163)}h20`, 4, ORANGE),
      { o: [x, top + 163] },
    );

  const scoreboard =
    shape(box(56, top + 136, 194, top + 190, r, 10, 1.2), INK, 3) +
    card(90, 'tal-v') +
    card(160, 'tal-h') +
    line(`M125,${num(top + 154)}v0M125,${num(top + 172)}v0`, 5, CREAM, { opacity: '.8' }) +
    line(`M125,${num(top + 190)}V${num(top + 212)}`, 3) +
    shape(
      drawn(
        [
          [114, top + 212],
          [136, top + 212],
          [132, top + 236],
          [118, top + 236],
        ],
        r,
        8,
        1,
      ),
      ORANGE,
      2.6,
    ) +
    ring(125, top + 252, 20, CHEESE, 3) +
    sparkle(125, top + 252, 9, CREAM, 2);

  const crestShield =
    shape(`M246,${num(top + 152)}h28v16q0,14 -14,22q-14,-8 -14,-22Z`, ORANGE, 2.8) +
    line(`M252,${num(top + 163)}l8,7l8,-7`, 3, CREAM);

  const podium = (() => {
    const block = (x1, x2, h, medal) =>
      shape(rect(x1, ground - h, x2, ground - 1), STONE, 2.8) +
      ring((x1 + x2) / 2, ground - h / 2 - 1, 6.4, medal, 2.4);
    return (
      block(-58, -37, 30, SILVER) +
      block(-17, 4, 20, BRONZE) +
      block(-38, -16, 46, CHEESE) +
      line(`M-27,${num(ground - 47)}v-7M-33,${num(ground - 47)}h12`, 3.2) +
      shape(`M-37,${num(ground - 72)}h20q0,16 -10,17q-10,-1 -10,-17Z`, CHEESE, 2.6)
    );
  })();

  const target = (() => {
    const cx = 346,
      cy = ground - 40;
    return (
      line(
        `M${cx - 8},${num(cy + 12)}L${cx - 15},${num(ground - 1)}M${cx + 8},${num(cy + 12)}L${cx + 15},${num(ground - 1)}`,
        3.4,
      ) +
      ring(cx, cy, 21, CREAM, 3) +
      ring(cx, cy, 13.5, SKY, 2.4) +
      ring(cx, cy, 6.2, ORANGE, 2.2) +
      line(`M${cx + 3},${num(cy - 3)}L${cx + 21},${num(cy - 19)}`, 2.8) +
      line(`M${cx + 16},${num(cy - 21)}l5,2l1,5`, 2.4, ORANGE_DARK)
    );
  })();

  return (
    flags +
    hall +
    slit(123, eave + 38) +
    slit(197, eave + 38) +
    banners +
    cornice(r, top, TRIM) +
    tint(rect(31, top + 16, 289, top + 26), INK, 0.3) +
    turret(-1) +
    turret(1) +
    windowFrame(r, top, scoreboard) +
    crestShield +
    door(r, top, ORANGE_DARK, false) +
    lights(r, top) +
    board(r, top) +
    sign(r, top) +
    podium +
    target
  );
};

module.exports = {
  id: 'bydel',
  seed: 71,
  roof: HALL + FLAGS + 2,
  head: 4,
  side: 60,
  draw,
};
