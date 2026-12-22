'use strict';

module.exports = (G, C) => {
  const { INK, CREAM, ORANGE, CRUST } = G;
  const { seeded, drawn, box, shape, soft, line, dot, bun } = G;

  const limb = (d, colour) => line(d, 8.4) + line(d, 4.6, colour);
  const burst = (x, y) =>
    line(`M${x - 16},${y + 4}l-9,-8M${x},${y - 4}l0,-12M${x + 16},${y + 4}l9,-8`, 3, C.glow);
  const drop = (x, y) => shape(`M${x},${y}q7,10 0,15q-7,-5 0,-15Z`, C.sky, 2);

  const bakerArms = {
    idle: {
      behind: limb('M13,98Q2,102 5,112', CRUST) + limb('M107,98Q118,102 115,112', CRUST),
      hands: [
        [5, 113],
        [115, 113],
      ],
      extra: '',
    },
    point: {
      behind: limb('M13,98Q3,104 8,112', CRUST) + limb('M105,94Q124,88 140,84', CRUST),
      hands: [
        [8, 113],
        [143, 84],
      ],
      extra: line('M148,83L160,80', 6) + line('M148,83L160,80', 3, CRUST),
    },
    cheer: {
      behind: limb('M14,90Q-4,76 -2,56', CRUST) + limb('M106,90Q124,76 122,56', CRUST),
      hands: [
        [-2, 53],
        [122, 53],
      ],
      extra: burst(60, 4),
    },
    wince: {
      behind: limb('M14,98Q-2,92 4,74', CRUST) + limb('M106,98Q122,92 116,74', CRUST),
      hands: [
        [6, 72],
        [114, 72],
      ],
      extra: drop(112, 34),
    },
    hold: {
      behind:
        limb('M13,98Q2,102 5,112', CRUST) +
        line('M134,128L134,22', 8) +
        line('M134,128L134,22', 4.2, C.board) +
        shape(box(114, -30, 154, 26, seeded(887), 12, 0.8), C.board, 3) +
        line('M124,-18L144,-18', 2, INK, { opacity: '.25' }) +
        limb('M105,96Q122,100 132,94', CRUST),
      hands: [
        [5, 113],
        [134, 93],
      ],
      extra: '',
    },
  };

  const BAKER_MOOD = { idle: 'smile', point: 'look', cheer: 'grin', wince: 'ouch', hold: 'smile' };

  const baker = pose => {
    const r = seeded(883);
    const arms = bakerArms[pose];
    const band = drawn(
      [
        [20, 60],
        [40, 50],
        [60, 47],
        [80, 50],
        [100, 60],
        [99, 72],
        [80, 62],
        [60, 59],
        [40, 62],
        [21, 72],
      ],
      r,
      8,
      0.7,
    );
    const puff = drawn(
      [
        [22, 58],
        [9, 44],
        [13, 26],
        [34, 13],
        [60, 9],
        [88, 12],
        [109, 26],
        [111, 46],
        [98, 58],
        [80, 50],
        [60, 47],
        [40, 50],
      ],
      r,
      9,
      1,
    );
    const bib = 'M31,98L89,98L92,112Q90,122 80,122L40,122Q30,122 28,112Z';
    return (
      arms.behind +
      bun(r, 60, 118, 100, BAKER_MOOD[pose]) +
      line('M31,99Q22,88 19,76M89,99Q98,88 101,76', 6) +
      line('M31,99Q22,88 19,76M89,99Q98,88 101,76', 3, C.cap) +
      shape(bib, C.cap, 2.8) +
      line('M48,108L72,108L70,117L50,117Z', 2, INK, { opacity: '.35' }) +
      soft('M83,82q5,-4 9,0q2,5 -4,6q-6,0 -5,-6Z', CREAM) +
      shape(puff, C.cap, 3.2) +
      line('M36,44Q34,28 44,20M84,44Q88,28 80,19', 2.4, C.capShade) +
      line('M24,36Q30,22 46,18', 3, '#FFFFFF') +
      shape(band, C.cap, 3.2) +
      line('M25,66Q42,56 60,54Q78,56 95,66', 2.2, C.capShade) +
      arms.hands
        .map(([x, y]) => dot(x, y, 6, CRUST, { stroke: INK, 'stroke-width': '2.4' }))
        .join('') +
      arms.extra
    );
  };

  const leg = () => {
    const r = seeded(73);
    return (
      line('M15,0L15,36', 6) +
      shape(
        drawn(
          [
            [6, 32],
            [28, 32],
            [31, 47],
            [3, 47],
          ],
          r,
          6,
          0.8,
        ),
        ORANGE,
        3,
      )
    );
  };

  const naut = mood => {
    const r = seeded(67);
    return (
      shape(box(98, 72, 128, 118, r, 8, 1.2), '#9AA8C8', 3.2) +
      line('M104,84L122,84M104,96L122,96', 2.2, INK, { opacity: '.4' }) +
      line('M70,30L70,10', 3.2) +
      dot(70, 8, 4.5, ORANGE, { stroke: INK, 'stroke-width': '2.4' }) +
      bun(r, 70, 112, 92, mood) +
      `<ellipse cx="70" cy="76" rx="58" ry="52" fill="rgba(255,255,255,.22)" stroke="${INK}" stroke-width="3.4"/>` +
      line(
        G.curve(
          [
            [26, 64],
            [36, 42],
            [56, 30],
          ],
          false,
        ),
        4,
        '#FFFFFF',
        { opacity: '.85' },
      )
    );
  };

  const nautArms = {
    idle: {
      mood: 'look',
      arms: ['M16,94Q4,102 8,116', 'M124,94Q136,102 132,116'],
      hands: [
        [8, 118],
        [132, 118],
      ],
      extra: '',
    },
    point: {
      mood: 'look',
      arms: ['M16,94Q4,102 8,116', 'M124,90Q142,84 156,72'],
      hands: [
        [8, 118],
        [158, 70],
      ],
      extra: '',
    },
    cheer: {
      mood: 'grin',
      arms: ['M18,72Q0,56 4,36', 'M122,72Q140,56 136,36'],
      hands: [
        [4, 33],
        [136, 33],
      ],
      extra: burst(70, -14),
    },
    wince: {
      mood: 'ouch',
      arms: ['M16,92Q0,86 8,68', 'M124,92Q140,86 132,68'],
      hands: [
        [10, 66],
        [130, 66],
      ],
      extra: drop(132, 14),
    },
    hold: {
      mood: 'smile',
      arms: ['M124,92Q142,100 150,118', 'M112,112Q130,122 146,130'],
      hands: [
        [151, 121],
        [148, 133],
      ],
      extra: '',
    },
  };

  const apprenticeLegs = () =>
    soft('M30,158a42,7 0 1 0 84,0a42,7 0 1 0 -84,0Z', INK, { opacity: '.18' }) +
    `<g transform="translate(37.8 109.5) scale(.988)">${leg()}</g>` +
    `<g transform="translate(68.6 109.5) scale(.988)">${leg()}</g>`;

  const apprentice = pose => {
    const { mood, arms, hands, extra } = nautArms[pose];
    return (
      naut(mood) +
      arms.map(d => limb(d, ORANGE)).join('') +
      hands
        .map(([x, y]) => dot(x, y, 6.5, ORANGE, { stroke: INK, 'stroke-width': '2.4' }))
        .join('') +
      extra
    );
  };

  return { baker, apprentice, apprenticeLegs, POSES: Object.keys(bakerArms) };
};
