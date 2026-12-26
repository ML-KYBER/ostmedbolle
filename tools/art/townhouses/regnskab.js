import shared from './parts.js';
import battlements from './battlements.js';

const WALL = '#FFB43F';
const TRIM = '#E09A28';
const STONE = '#FFF3D6';
const SHADE = '#8A4B00';
const IRON = '#5A4A42';
const ATTIC = 38;
const SCALE = 1.1;

const draw = (kit, r, top) => {
  const {
    INK,
    CREAM,
    CHEESE,
    ORANGE,
    WOOD,
    num,
    box,
    poly,
    shape,
    soft,
    line,
    dot,
    ring,
    snowCap,
    piece,
    cornice,
    windowFrame,
    door,
    board,
    sign,
    lights,
    chart,
    GLASS,
    rect,
    tint,
  } = kit;
  const { marks, tonedBox, curtain, lamp } = shared(kit);
  const { tube, capped } = battlements(kit);
  const ground = top + 400;
  const attic = top - 8 - ATTIC;
  const deck = attic - 12;
  const rail = deck - 24;
  const plinth = rail - 6;
  const wallFill = `var(--mur, ${WALL})`;
  const stoneFill = `var(--mur-to, ${STONE})`;

  const tallWindow = (cx, life) => {
    const y1 = top + 72;
    const y2 = top + 224;
    return (
      soft(rect(cx - 22, y1 - 6, cx + 22, y2 + 2), stoneFill) +
      shape(rect(cx - 15, y1, cx + 15, y2), GLASS, 3) +
      life +
      line(
        `M${cx},${num(y1 + 1)}V${num(y2)}M${cx - 15},${num(y1 + 38)}h30M${cx - 15},${num(y1 + 76)}h30M${cx - 15},${num(y1 + 114)}h30`,
        2.2,
      ) +
      line(`M${cx - 9},${num(y1 + 8)}v20`, 2.2, '#FFFFFF', { opacity: '.6' }) +
      shape(box(cx - 27, y2, cx + 27, y2 + 9, r, 14, 0.6), stoneFill, 2.6) +
      shape(
        poly([
          [cx - 31, y1 - 7],
          [cx, y1 - 34],
          [cx + 31, y1 - 7],
        ]),
        stoneFill,
        3,
      ) +
      snowCap(
        [
          [cx - 28, y1 - 15],
          [cx, y1 - 40],
          [cx + 28, y1 - 15],
          [cx + 21, y1 - 10],
          [cx, y1 - 29],
          [cx - 21, y1 - 10],
        ],
        r,
      )
    );
  };

  const wing = side => {
    const x1 = side < 0 ? -54 : 306;
    const x2 = side < 0 ? 14 : 374;
    const cx = (x1 + x2) / 2;
    const wingTop = top - 22;
    const base = top + 262;
    return (
      shape(box(x1, wingTop, x2, ground, r, 44, 1.4), wallFill, 3.4) +
      (side > 0 ? tint(rect(x1 + 1.5, wingTop + 12, x2 - 1.5, base), SHADE, 0.12) : '') +
      tint(rect(x1 + 1.5, base + 10, x2 - 1.5, ground - 1.5), SHADE, side > 0 ? 0.28 : 0.18) +
      marks(
        [34, 68, 102]
          .map(
            (dy, i) =>
              `M${x1 + 3},${num(base + dy + 10)}H${x2 - 3}` +
              (side < 0 || i !== 1
                ? `M${num(cx + (i % 2 ? 16 : -14))},${num(base + dy + 10)}v${i === 2 ? 26 : 34}`
                : ''),
          )
          .join('') + `M${num(cx + 16)},${num(base + 12)}v32`,
        SHADE,
        0.42,
        2.2,
      ) +
      soft(rect(x1 + 1.5, base, x2 - 1.5, base + 11), stoneFill) +
      marks(`M${x1 + 2},${num(base + 11)}H${x2 - 2}`, SHADE, 0.4, 2) +
      soft(rect(x1 + 1.5, top - 2, x2 - 1.5, top + 9), stoneFill) +
      marks(`M${x1 + 2},${num(top + 9)}H${x2 - 2}`, SHADE, 0.4, 2) +
      shape(box(x1 - 4, wingTop - 4, x2 + 4, wingTop + 9, r, 20, 0.8), stoneFill, 2.8) +
      capped(x1 - 5, x2 + 5, wingTop - 9, r)
    );
  };

  const vault = (() => {
    const cx = 340;
    const cy = top + 331;
    return (
      dot(cx, cy, 29, 'var(--boks-skaer, transparent)', { opacity: '.5' }) +
      ring(cx, cy, 23, stoneFill, 3) +
      ring(cx, cy, 16.5, 'var(--boks, #DDEFF8)', 2.8) +
      line(
        `M${cx - 6},${num(cy - 15)}V${num(cy + 15)}M${cx + 6},${num(cy - 15)}V${num(cy + 15)}M${cx - 16},${num(cy)}H${cx + 16}`,
        2.6,
      )
    );
  })();

  const chest = (() => {
    const x1 = -58;
    const x2 = -18;
    const y = ground;
    return (
      shape(
        `M${x1},${num(y - 1)}V${num(y - 24)}Q${x1},${num(y - 38)} ${(x1 + x2) / 2},${num(y - 38)}Q${x2},${num(y - 38)} ${x2},${num(y - 24)}V${num(y - 1)}Z`,
        IRON,
        3,
      ) +
      line(`M${x1 + 1},${num(y - 23)}H${x2 - 1}`, 2.6) +
      line(
        `M${x1 + 10},${num(y - 36)}V${num(y - 2)}M${x2 - 10},${num(y - 36)}V${num(y - 2)}`,
        4.2,
        CHEESE,
      ) +
      shape(rect(-43, y - 27, -33, y - 15), CHEESE, 2.4) +
      dot(-38, y - 21, 2, INK)
    );
  })();

  const wheel = (cx, cy, radius) =>
    ring(cx, cy, radius, CHEESE, 2.8) +
    dot(cx - radius * 0.3, cy - radius * 0.25, radius * 0.2, TRIM) +
    dot(cx + radius * 0.35, cy + radius * 0.1, radius * 0.16, TRIM) +
    dot(cx - radius * 0.1, cy + radius * 0.45, radius * 0.13, TRIM);

  const coins = [0, 1, 2]
    .map(i =>
      shape(
        box(
          -13 + (i % 2) * 2,
          ground - 9 - i * 8,
          11 + (i % 2) * 2,
          ground - 1 - i * 8,
          r,
          12,
          0.5,
        ),
        CHEESE,
        2.4,
      ),
    )
    .join('');

  const hall =
    shape(box(12, attic, 308, ground, r, 44, 1.8), wallFill, 3.6) +
    tint(rect(13.5, top + 374, 306.5, ground - 1.5), SHADE, 0.25) +
    tint(rect(13.5, attic + 1.5, 306.5, attic + 10), SHADE, 0.2) +
    tint(rect(294, top + 27, 306.5, top + 374), SHADE, 0.1) +
    marks(
      [136, 170, 204, 238, 272].map(dy => `M16,${num(top + dy)}H33`).join(''),
      SHADE,
      0.42,
      2.2,
    );

  const bead = (x, y, colour) => ring(x, y, 5.2, colour, 2.2);
  const rodA = top - 33;
  const rodB = top - 20;
  const abacus =
    shape(box(52, top - 43, 268, top - 10, r, 30, 0.8), stoneFill, 3) +
    tint(rect(53.5, top - 41.5, 266.5, top - 36), SHADE, 0.18) +
    line(`M56,${num(rodA)}H264M56,${num(rodB)}H264`, 2.4) +
    [68, 78.6].map(x => bead(x, rodA, CHEESE)).join('') +
    [239.4, 250, 260.6].map(x => bead(x, rodA, CHEESE)).join('') +
    [68, 78.6, 89.2].map(x => bead(x, rodB, ORANGE)).join('') +
    bead(260.6, rodB, ORANGE) +
    piece('kugler-1', [112, 122.6, 133.2].map(x => bead(x, rodA, ORANGE)).join(''), {
      o: [122.6, rodA],
    }) +
    piece('kugler-2', [206, 216.6].map(x => bead(x, rodB, CHEESE)).join(''), {
      o: [211.3, rodB],
    }) +
    ring(32, top - 26.5, 9, CHEESE, 2.6) +
    dot(32, top - 26.5, 3, TRIM) +
    ring(288, top - 26.5, 9, CHEESE, 2.6) +
    dot(288, top - 26.5, 3, TRIM);

  const balusters = [42, 58, 74, 90, 106, 214, 230, 246, 262, 278]
    .map(x => tube([x, deck - 3], [x, rail + 6], 4.6, stoneFill, 1.7))
    .join('');

  const crown =
    balusters +
    tonedBox(2, deck, 318, attic + 2, r, 30, stoneFill, SHADE, 0.12, 3.4) +
    shape(box(12, rail, 30, deck, r, 12, 0.6), stoneFill, 2.8) +
    shape(box(290, rail, 308, deck, r, 12, 0.6), stoneFill, 2.8) +
    shape(box(28, rail, 124, rail + 7, r, 20, 0.5), stoneFill, 2.6) +
    shape(box(196, rail, 292, rail + 7, r, 20, 0.5), stoneFill, 2.6) +
    ring(21, rail - 8, 8, stoneFill, 2.8) +
    ring(299, rail - 8, 8, stoneFill, 2.8) +
    shape(box(122, plinth, 198, deck, r, 16, 0.8), stoneFill, 3) +
    tint(rect(184, plinth + 1.5, 196.5, deck - 1), SHADE, 0.14) +
    shape(box(116, plinth - 5, 204, plinth + 4, r, 16, 0.6), stoneFill, 2.8) +
    capped(30, 122, rail - 5, r) +
    capped(198, 290, rail - 5, r);

  const scales = (() => {
    const cx = 160;
    const y = plinth - 5;
    const reach = 34 * SCALE;
    const post = 46 * SCALE;
    const beam = y - post;
    const pan = (x, load) =>
      line(
        `M${num(x)},${num(beam)}L${num(x - 12)},${num(beam + 25)}M${num(x)},${num(beam)}L${num(x + 12)},${num(beam + 25)}`,
        2,
      ) +
      load +
      shape(
        `M${num(x - 17)},${num(beam + 25)}Q${num(x)},${num(beam + 41)} ${num(x + 17)},${num(beam + 25)}Z`,
        CHEESE,
        2.8,
      );
    return (
      piece(
        'stang',
        shape(
          poly([
            [cx - 12, y + 1],
            [cx + 12, y + 1],
            [cx + 6, y - 9],
            [cx - 6, y - 9],
          ]),
          WOOD,
          2.8,
        ) + line(`M${cx},${num(y - 8)}V${num(beam)}`, 4.4),
        { o: [cx, y] },
      ) +
      piece(
        'skaal-v',
        pan(
          cx - reach,
          `<ellipse cx="${num(cx - reach)}" cy="${num(beam + 22)}" rx="8" ry="3" fill="${CHEESE}" stroke="${INK}" stroke-width="2"/>` +
            `<ellipse cx="${num(cx - reach)}" cy="${num(beam + 17.6)}" rx="8" ry="3" fill="${CHEESE}" stroke="${INK}" stroke-width="2"/>`,
        ),
        { o: [cx - reach, beam] },
      ) +
      piece(
        'skaal-h',
        pan(
          cx + reach,
          shape(
            poly([
              [cx + reach - 10, beam + 25],
              [cx + reach + 10, beam + 25],
              [cx + reach + 10, beam + 13],
            ]),
            CHEESE,
            2.2,
          ),
        ),
        { o: [cx + reach, beam] },
      ) +
      piece(
        'bjaelke',
        line(`M${num(cx - reach)},${num(beam)}H${num(cx + reach)}`, 7) +
          line(`M${num(cx - reach)},${num(beam)}H${num(cx + reach)}`, 3, CHEESE) +
          ring(cx, beam, 5.2, CHEESE, 2.6),
        { o: [cx, beam] },
      )
    );
  })();

  const portico = (() => {
    const beam = top + 152;
    const shaft = x =>
      shape(box(x, beam + 22, x + 13, ground - 11, r, 40, 0.6), stoneFill, 2.8) +
      marks(`M${num(x + 9.4)},${num(beam + 26)}V${num(ground - 14)}`, SHADE, 0.3, 2.4) +
      shape(box(x - 2.5, beam + 14, x + 15.5, beam + 23, r, 10, 0.4), stoneFill, 2.6) +
      shape(box(x - 2.5, ground - 12, x + 15.5, ground - 0.5, r, 10, 0.4), stoneFill, 2.6);
    return (
      dot(260, beam - 15, 21, 'var(--banklampe-skaer, transparent)', { opacity: '.55' }) +
      shaft(215.5) +
      shaft(292.5) +
      tonedBox(213, beam, 311, beam + 15, r, 24, stoneFill, SHADE, 0.1, 3) +
      capped(215, 249, beam - 4, r) +
      capped(272, 308, beam - 4, r) +
      line(`M260,${num(beam)}v-6`, 3.4) +
      line(`M253,${num(beam - 5)}H267`, 3.2) +
      ring(260, beam - 15, 9.5, `var(--banklampe, ${CREAM})`, 2.8) +
      line(`M256,${num(beam - 19)}q1.5,-2.5 4,-2.5`, 2, '#FFFFFF', { opacity: '.7' })
    );
  })();

  return (
    wing(-1) +
    wing(1) +
    tallWindow(-20, curtain(-33.5, top + 73.5, 27, 104)) +
    tallWindow(340, lamp(340, top + 223, 1.25)) +
    vault +
    hall +
    abacus +
    crown +
    scales +
    tint(rect(31, top + 16, 289, top + 26), SHADE, 0.2) +
    cornice(r, top, TRIM) +
    windowFrame(r, top, chart(top)) +
    portico +
    door(r, top, WOOD) +
    lights(r, top) +
    board(r, top) +
    sign(r, top) +
    chest +
    wheel(-6, ground - 37, 12) +
    coins
  );
};

export default {
  id: 'regnskab',
  seed: 61,
  roof: ATTIC + 112,
  head: 4,
  side: 60,
  draw,
};
