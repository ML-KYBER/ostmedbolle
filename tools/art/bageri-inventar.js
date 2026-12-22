'use strict';

module.exports = (G, C) => {
  const {
    INK,
    CREAM,
    PAPER,
    CHEESE,
    ORANGE,
    WOOD,
    RED,
    num,
    seeded,
    curve,
    wobble,
    oval,
    drawn,
    box,
    shape,
    soft,
    line,
    dot,
    ring,
    blob,
    poly,
  } = G;
  const { ellipse, hard, loaf } = require('./bageri-dele.js')(G, C);

  const basket = (random, x, y, w, h) => {
    let weave = '';
    for (let i = 1; i < 5; i++)
      weave += `M${num(x - w / 2 + (i * w) / 5)},${y - h + 4}l-3,${h - 6}`;
    return (
      shape(
        drawn(
          [
            [x - w / 2, y - h],
            [x + w / 2, y - h],
            [x + w / 2 - 8, y],
            [x - w / 2 + 8, y],
          ],
          random,
          14,
          1,
        ),
        C.woodLight,
        2.8,
      ) +
      line(weave + `M${x - w / 2 + 3},${y - h / 2}L${x + w / 2 - 3},${y - h / 2}`, 2, INK, {
        opacity: '.35',
      })
    );
  };

  const breadRack = random => {
    const shelf = y =>
      hard(box(-486, y, -84, y + 12, random, 40, 1), 4) +
      shape(box(-486, y, -84, y + 12, random, 40, 1), WOOD, 3);
    let stripes = '';
    for (let i = 0; i < 10; i++)
      stripes += `<path d="M${-486 + i * 40.2},236l40.2,0l0,26a20.1,10 0 0 1 -40.2,0Z" fill="${i % 2 ? CREAM : ORANGE}" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>`;
    return (
      shape(box(-482, 262, -470, 612, random, 50, 1), WOOD, 3) +
      shape(box(-100, 262, -88, 612, random, 50, 1), WOOD, 3) +
      loaf(random, -420, 348, 76, 50) +
      loaf(random, -330, 350, 88, 40, C.loafDark) +
      loaf(random, -236, 348, 64, 56, C.loafPale) +
      loaf(random, -148, 350, 78, 44) +
      shelf(348) +
      loaf(random, -404, 428, 60, 50, C.loafPale) +
      loaf(random, -356, 432, 60, 44) +
      basket(random, -380, 448, 130, 40) +
      loaf(random, -196, 428, 64, 48, C.loafDark) +
      loaf(random, -150, 432, 56, 44) +
      basket(random, -172, 448, 124, 40) +
      shelf(448) +
      loaf(random, -420, 548, 70, 44, C.loafDark) +
      loaf(random, -338, 548, 74, 52) +
      loaf(random, -246, 548, 82, 40, C.loafPale) +
      loaf(random, -152, 548, 70, 50, C.loafDark) +
      shelf(548) +
      stripes +
      line('M-486,236L-84,236', 3.4)
    );
  };

  const sheetRack = random => {
    let trays = '';
    for (let i = 0; i < 6; i++) {
      const y = 330 + i * 92;
      let buns = '';
      for (let k = 0; k < 4; k++)
        buns += shape(
          `M${num(866 + k * 32)},${y}a14,13 0 0 1 28,0Z`,
          (i + k) % 3 ? C.loaf : C.loafPale,
          2.4,
        );
      trays += buns + shape(box(852, y, 998, y + 9, random, 30, 0.8), C.ironLight, 2.6);
    }
    return (
      shape(box(842, 250, 856, 892, random, 60, 1), C.iron, 3) +
      shape(box(994, 250, 1008, 892, random, 60, 1), C.iron, 3) +
      shape(box(838, 240, 1012, 256, random, 40, 1), C.iron, 3) +
      trays
    );
  };

  const sack = (random, x, y, w, h) =>
    hard(
      drawn(
        [
          [x - w / 2 + 8, y - h],
          [x + w / 2 - 8, y - h],
          [x + w / 2, y],
          [x - w / 2, y],
        ],
        random,
        18,
        2,
      ),
      4,
    ) +
    shape(
      drawn(
        [
          [x - w / 2 + 8, y - h],
          [x + w / 2 - 8, y - h],
          [x + w / 2, y],
          [x - w / 2, y],
        ],
        random,
        18,
        2,
      ),
      C.sack,
      3.2,
    ) +
    line(`M${x - w / 2 + 14},${y - h + 12}q${num(w / 2 - 14)},10 ${num(w - 28)},0`, 2.4, INK, {
      opacity: '.35',
    }) +
    shape(ellipse(random, x, y - h / 2 + 6, 15, 15, 0.8, 14), CHEESE, 2.4);

  const table = random => {
    const top = drawn(
      [
        [78, 612],
        [772, 612],
        [790, 740],
        [60, 740],
      ],
      random,
      40,
      1.4,
    );
    let dust = '';
    const flour = seeded(31);
    for (let i = 0; i < 26; i++)
      dust += dot(250 + flour() * 300, 632 + flour() * 96, 1.6 + flour() * 2.2, CREAM);
    return (
      soft(
        poly([
          [40, 884],
          [820, 884],
          [840, 912],
          [60, 912],
        ]),
        INK,
        { opacity: '.16' },
      ) +
      shape(box(96, 760, 126, 884, random, 30, 1), C.woodDark, 3) +
      shape(box(724, 760, 754, 884, random, 30, 1), C.woodDark, 3) +
      shape(box(66, 772, 100, 892, random, 30, 1), WOOD, 3.2) +
      shape(box(750, 772, 784, 892, random, 30, 1), WOOD, 3.2) +
      shape(box(60, 738, 790, 778, random, 40, 1.2), WOOD, 3.4) +
      shape(box(350, 746, 470, 770, random, 30, 0.8), C.woodDark, 2.6) +
      ring(410, 758, 5, CHEESE, 2.2) +
      shape(top, C.woodLight, 3.4) +
      line('M72,654L778,654M66,698L784,698', 2, INK, { opacity: '.16' }) +
      soft(blob(385, 682, 138, 40, 7, random, 2.4), CREAM, { opacity: '.9' }) +
      dust
    );
  };

  const tableProps = random => {
    const cloth = drawn(
      [
        [236, 660],
        [322, 656],
        [330, 706],
        [242, 712],
      ],
      random,
      14,
      1.2,
    );
    const small = drawn(
      [
        [578, 646],
        [680, 642],
        [688, 686],
        [584, 692],
      ],
      random,
      16,
      1,
    );
    return (
      hard(cloth, 3) +
      shape(cloth, CREAM, 3) +
      line('M248,664L254,708M262,662L268,707M306,658L314,704', 3.4, RED) +
      line('M240,676L326,672', 2, INK, { opacity: '.25' }) +
      shape(ellipse(random, 312, 628, 34, 13, 0.8), C.sky, 2.8) +
      soft(ellipse(random, 312, 623, 26, 9, 0.8), CREAM) +
      shape('M280,628Q312,650 344,628L338,642Q312,654 286,642Z', C.sky, 2.8) +
      hard(small, 3) +
      shape(small, C.board, 3) +
      ring(596, 668, 5, C.woodLight, 2.2) +
      line('M616,654L668,650M620,672L674,668', 1.8, INK, { opacity: '.25' }) +
      line('M756,676L800,662', 12) +
      line('M756,676L800,662', 7, C.ironDark) +
      hard(ellipse(random, 724, 688, 44, 17, 0.8), 3) +
      shape(ellipse(random, 724, 688, 44, 17, 0.8), C.ironDark, 3) +
      soft(ellipse(random, 724, 690, 35, 11, 0.6), C.dark)
    );
  };

  const counter = random => {
    const top = drawn(
      [
        [-506, 612],
        [-58, 612],
        [-40, 740],
        [-524, 740],
      ],
      random,
      40,
      1.4,
    );
    let panels = '';
    for (let x = -500; x < -60; x += 150)
      panels += shape(box(x, 790, x + 130, 990, random, 40, 1.2), C.salmonLight, 3);
    let scallops = '';
    for (let i = 0; i < 14; i++) {
      const t = (Math.PI * 2 * i) / 14;
      scallops += ring(-270 + 96 * Math.cos(t), 684 + 34 * Math.sin(t), 9, CREAM, 1.8, {
        'stroke-opacity': '.32',
      });
    }
    return (
      shape(box(-524, 738, -40, 1020, random, 50, 1.4), C.salmon, 3.4) +
      panels +
      shape(box(-528, 738, -36, 764, random, 40, 1), CREAM, 3.2) +
      shape(top, PAPER, 3.4) +
      scallops +
      soft(ellipse(random, -270, 684, 94, 33, 1), CREAM) +
      line(curve(wobble(oval(-270, 684, 80, 27, 22), random, 0.8)), 1.8, INK, { opacity: '.18' }) +
      hard(ellipse(random, -128, 702, 22, 8, 0.6, 14), 3) +
      shape('M-150,702Q-150,676 -128,676Q-106,676 -106,702Z', CHEESE, 2.8) +
      shape(ellipse(random, -128, 702, 24, 7, 0.6, 14), C.cheeseDark, 2.6) +
      ring(-128, 674, 5, CHEESE, 2.4) +
      line('M-142,692Q-140,682 -132,680', 2.6, '#FFFFFF', { opacity: '.7' })
    );
  };

  return { breadRack, sheetRack, sack, table, tableProps, counter };
};
