import partsOf from './parts.js';
import fixturesOf from './fixtures.js';

export default (G, C) => {
  const {
    INK,
    CREAM,
    CHEESE,
    WOOD,
    RED,
    num,
    seeded,
    drawn,
    box,
    shape,
    soft,
    line,
    dot,
    ring,
    poly,
  } = G;
  const { rect, group, ellipse, hard, loaf, X0, X1, Y0, Y1 } = partsOf(G, C);
  const { breadRack, sheetRack, sack, table, tableProps, counter } = fixturesOf(G, C);

  const wall = random => {
    let grout = '';
    for (let y = 552; y < 700; y += 50) grout += `M${X0},${y}L${X1},${y}`;
    for (let row = 0; row < 4; row++)
      for (let x = X0 + (row % 2 ? 30 : 0); x < X1; x += 60)
        grout += `M${x},${502 + row * 50}l0,50`;
    return (
      rect(X0, Y0, X1 - X0, 568 - Y0, C.wall) +
      rect(X0, 502, X1 - X0, 200, CREAM) +
      line(grout, 2, C.grout) +
      rect(X0, 486, X1 - X0, 16, C.salmon) +
      line(`M${X0},486L${X1},486M${X0},502L${X1},502`, 3) +
      rect(X0, Y0, X1 - X0, 114, WOOD) +
      line(`M${X0},-4L${X1},-4`, 2.4, INK, { opacity: '.3' }) +
      line(
        drawn(
          [
            [X0, 34],
            [X1, 34],
          ],
          random,
          60,
          1.6,
          false,
        ),
        3.4,
      )
    );
  };

  const floor = random => {
    let seams = '';
    const rows = [714, 772, 846, 936, 1010];
    for (let i = 0; i < rows.length - 1; i++) {
      const width = 96 + i * 26;
      for (let x = X0 - (i % 2 ? width / 2 : 0); x < X1; x += width)
        seams += `M${num(x)},${rows[i]}L${num(x - 10)},${rows[i + 1]}`;
      if (i) seams += `M${X0},${rows[i]}L${X1},${rows[i]}`;
    }
    let light = '';
    for (let i = 0; i < rows.length - 1; i++) {
      const width = 96 + i * 26;
      for (let x = X0 - (i % 2 ? width / 2 : 0), k = 0; x < X1; x += width, k++)
        if ((k + i) % 2)
          light += poly([
            [x, rows[i]],
            [x + width, rows[i]],
            [x + width - 10, rows[i + 1]],
            [x - 10, rows[i + 1]],
          ]);
    }
    return (
      rect(X0, 700, X1 - X0, Y1 - 700, C.tile) +
      soft(light, C.tileLight) +
      line(seams, 2.2, INK, { opacity: '.28' }) +
      shape(box(X0 - 10, 700, X1 + 10, 716, random, 70, 1.2), WOOD, 3)
    );
  };

  const windowView = random => {
    const stars = [
      [226, 236, 7],
      [286, 262, 5],
      [352, 232, 6],
      [388, 286, 5],
      [236, 318, 4],
      [334, 318, 4],
    ]
      .map(([x, y, size]) => G.sparkle(x, y, size, CREAM, 0))
      .join('');
    const moon = soft('M370,240a22,22 0 1 0 22,30a17,17 0 0 1 -22,-30Z', C.moon);
    const roofs = poly([
      [198, 472],
      [198, 420],
      [222, 396],
      [246, 420],
      [246, 432],
      [262, 432],
      [262, 404],
      [276, 404],
      [276, 432],
      [318, 432],
      [318, 412],
      [344, 386],
      [370, 412],
      [370, 426],
      [412, 426],
      [412, 472],
    ]);
    const lit = rect(214, 432, 12, 14, C.glow) + rect(336, 420, 12, 14, C.glow);
    return (
      rect(198, 208, 214, 264, 'var(--himmel, #1B2446)') +
      soft('M198,472V372Q305,330 412,372V472Z', 'var(--himmel-lav, #2A3765)') +
      group(
        dot(338, 432, 44, C.glow) + dot(338, 432, 62, C.glow, { opacity: '.35' }),
        'opacity="var(--sol, 0)"',
      ) +
      group(stars + moon, 'opacity="var(--stjerner, 1)"') +
      soft(roofs, 'var(--tage, #2B2340)') +
      group(lit + dot(292, 366, 30, C.glow, { opacity: '.4' }), 'opacity="var(--gadelys, 1)"') +
      line('M292,472L292,384', 5) +
      shape(box(281, 354, 303, 382, random, 12, 0.6), 'var(--lygte, #FFD84A)', 2.6) +
      line('M277,353L307,353', 4)
    );
  };

  const windowFrame = random => {
    const hole = 'M198,208L412,208L412,472L198,472Z';
    return (
      shape(box(182, 192, 428, 488, random, 30, 1.4) + hole, CREAM, 3.4, {
        'fill-rule': 'evenodd',
      }) +
      shape(box(300, 208, 310, 472, random, 40, 0.8), CREAM, 2.6) +
      shape(box(198, 322, 412, 332, random, 40, 0.8), CREAM, 2.6) +
      line('M214,262L246,224M214,290L262,232', 4, '#FFFFFF', { opacity: '.3' }) +
      hard(box(172, 486, 438, 504, random, 30, 1), 4) +
      shape(box(172, 486, 438, 504, random, 30, 1), CREAM, 3.2)
    );
  };

  const clock = random => {
    const { x, y } = C.clock;
    let ticks = '';
    for (let i = 0; i < 12; i++) {
      const t = (Math.PI * 2 * i) / 12;
      const inner = i % 3 ? 31 : 27;
      ticks += `M${num(x + inner * Math.sin(t))},${num(y - inner * Math.cos(t))}L${num(x + 34 * Math.sin(t))},${num(y - 34 * Math.cos(t))}`;
    }
    return (
      hard(ellipse(random, x, y, 42, 42, 1), 4) +
      shape(ellipse(random, x, y, 42, 42, 1), CHEESE, 3.4) +
      shape(ellipse(random, x, y, 35, 35, 0.8), CREAM, 2.6) +
      line(ticks, 2.4)
    );
  };

  const lamp = (random, x) =>
    line(`M${x},34L${x},92`, 3.4) +
    ring(x, 136, 13, 'var(--paere, #FFE9A8)', 2.8) +
    hard(
      drawn(
        [
          [x - 14, 88],
          [x + 14, 88],
          [x + 44, 136],
          [x - 44, 136],
        ],
        random,
        14,
        1,
      ),
      4,
    ) +
    shape(
      drawn(
        [
          [x - 14, 88],
          [x + 14, 88],
          [x + 44, 136],
          [x - 44, 136],
        ],
        random,
        14,
        1,
      ),
      C.enamel,
      3.4,
    ) +
    line(`M${x - 20},100L${x - 34},126`, 3.4, '#FFFFFF', { opacity: '.4' }) +
    shape(box(x - 9, 78, x + 9, 90, random, 8, 0.6), C.enamelDark, 2.8);

  const jar = (random, x, y, w, h, fill) =>
    shape(box(x - w / 2, y - h, x + w / 2, y, random, 14, 0.8), C.glass, 2.8) +
    soft(box(x - w / 2 + 4, y - h * 0.66, x + w / 2 - 4, y - 3, random, 14, 0.6), fill) +
    line(`M${x - w / 2 + 7},${y - h + 10}l0,${num(h * 0.4)}`, 2.6, '#FFFFFF', { opacity: '.7' }) +
    shape(box(x - w / 2 - 3, y - h - 9, x + w / 2 + 3, y - h + 1, random, 12, 0.6), C.salmon, 2.6);

  const shelves = random => {
    const board = y =>
      hard(box(462, y, 792, y + 11, random, 40, 1), 4) +
      shape(box(462, y, 792, y + 11, random, 40, 1), WOOD, 3) +
      line(`M492,${y + 11}l-10,20M762,${y + 11}l10,20`, 3.4);
    return (
      loaf(random, 512, 150, 70, 52) +
      loaf(random, 596, 150, 84, 40, C.loafDark) +
      loaf(random, 668, 150, 54, 60, C.loafPale) +
      loaf(random, 742, 150, 72, 46) +
      board(150) +
      jar(random, 500, 232, 40, 54, CREAM) +
      jar(random, 552, 232, 40, 44, C.jam) +
      jar(random, 604, 232, 40, 54, CHEESE) +
      loaf(random, 676, 232, 76, 44, C.loafDark) +
      jar(random, 748, 232, 44, 60, C.loafPale) +
      board(232)
    );
  };

  const oven = random => {
    const { x, y } = C.dial;
    let vents = '';
    for (let i = 0; i < 4; i++) vents += `M${478 + i * 14},312l0,22`;
    const ticks = Array.from({ length: 7 }, (_, i) => {
      const t = (-120 + i * 40) * (Math.PI / 180);
      return `M${num(x + 22 * Math.sin(t))},${num(y - 22 * Math.cos(t))}L${num(x + 27 * Math.sin(t))},${num(y - 27 * Math.cos(t))}`;
    }).join('');
    return (
      hard(box(452, 284, 700, 650, random, 40, 1.4), 5) +
      shape(box(452, 284, 700, 650, random, 40, 1.4), C.ironDark, 3.6) +
      shape(box(444, 264, 708, 288, random, 40, 1.2), C.iron, 3.4) +
      shape(box(462, 298, 690, 348, random, 30, 1), C.iron, 3) +
      line(vents, 3.4) +
      ring(546, 323, 7, C.ironLight, 2.4) +
      group(dot(546, 323, 7, RED), 'opacity="var(--varme, 0)"') +
      ring(572, 323, 7, C.ironLight, 2.4) +
      group(dot(x, y, 31, C.ember), 'opacity="var(--varme, 0)"') +
      line(ticks, 2.2) +
      ring(x, y, 19, CREAM, 3) +
      rect(486, 372, 180, 140, C.cavity) +
      group(
        rect(486, 372, 180, 140, C.ember, ' opacity=".55"') +
          soft(ellipse(random, 576, 500, 80, 26, 1), C.glow, { opacity: '.5' }) +
          line('M500,386q10,-8 20,0t20,0t20,0t20,0t20,0t20,0t20,0t12,0', 4, C.glow),
        'opacity="var(--varme, 0)"',
      ) +
      line('M486,500L666,500', 3, INK, { opacity: '.5' }) +
      shape(box(470, 566, 682, 650, random, 40, 1), C.iron, 3) +
      rect(500, 584, 152, 16, C.dark) +
      shape(box(540, 548, 612, 558, random, 20, 0.6), CHEESE, 2.6)
    );
  };

  const back = () => {
    const r = seeded(811);
    return (
      wall(r) +
      floor(r) +
      windowView(r) +
      windowFrame(r) +
      clock(r) +
      shelves(r) +
      breadRack(r) +
      sheetRack(r) +
      sack(r, 1096, 890, 130, 96) +
      sack(r, 1168, 890, 100, 84) +
      sack(r, 1124, 800, 112, 84) +
      oven(r) +
      lamp(r, 385) +
      lamp(r, -270)
    );
  };

  const mid = () => {
    const r = seeded(823);
    return table(r) + tableProps(r) + counter(r);
  };

  const cone = x => `M${x - 31},140L${x + 31},140L${x + 186},694Q${x},790 ${x - 186},694Z`;

  const front = () => {
    const r = seeded(829);
    const hole = 'M490,376L662,376L662,508L490,508Z';
    const door = box(470, 358, 682, 526, r, 30, 1.2);
    return (
      rect(490, 376, 172, 132, C.glass, ' opacity=".12"') +
      group(rect(490, 376, 172, 132, C.ember, ' opacity=".16"'), 'opacity="var(--varme, 0)"') +
      line('M506,430L544,388M506,462L566,392', 5, '#FFFFFF', { opacity: '.28' }) +
      shape(door + hole, C.ironLight, 3.4, { 'fill-rule': 'evenodd' }) +
      dot(480, 368, 3, INK) +
      dot(672, 368, 3, INK) +
      dot(480, 516, 3, INK) +
      dot(672, 516, 3, INK) +
      line('M506,538L646,538', 13) +
      line('M506,538L646,538', 7.4, CHEESE) +
      line('M520,526L520,538M632,526L632,538', 5) +
      soft(cone(385) + cone(-270), C.glow, { opacity: 'var(--kegle, .18)' }) +
      soft(`M${X0},${Y0}H${X1}V${Y1}H${X0}Z${cone(385)}${cone(-270)}${hole}`, C.night, {
        'fill-rule': 'evenodd',
        opacity: 'var(--nat, .16)',
      })
    );
  };

  return { back, mid, front };
};
