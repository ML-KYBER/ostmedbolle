import partsOf from './parts.js';

export default (G, C) => {
  const { INK, CREAM, ORANGE, RED, num, seeded, drawn, shape, soft, line, dot, ring, blob } = G;
  const { rect, group, ellipse, hard, X0, X1, Y0, Y1 } = partsOf(G, C);

  const boardPage = () => {
    const r = seeded(839);
    const oy = C.boardPageY;
    let seams = '';
    for (let y = oy + 80; y < oy + Y1; y += 168)
      seams += drawn(
        [
          [X0, y],
          [X1, y],
        ],
        r,
        90,
        3,
        false,
      );
    let grain = '';
    const g = seeded(47);
    for (let i = 0; i < 40; i++) {
      const x = X0 + g() * (X1 - X0);
      const y = oy + Y0 + g() * (Y1 - Y0);
      grain += `M${num(x)},${num(y)}q${num(30 + g() * 40)},${num(g() * 8 - 4)} ${num(80 + g() * 90)},0`;
    }
    let dust = '';
    for (let i = 0; i < 60; i++)
      dust += dot(40 + g() * 620, oy + 150 + g() * 660, 1.6 + g() * 2.6, CREAM, { opacity: '.9' });
    const slab = drawn(
      [
        [186, oy + 336],
        [432, oy + 326],
        [450, oy + 342],
        [456, oy + 540],
        [440, oy + 558],
        [192, oy + 568],
        [172, oy + 552],
        [168, oy + 352],
      ],
      r,
      22,
      1.4,
    );
    const towel = drawn(
      [
        [-40, oy + 96],
        [150, oy + 70],
        [176, oy + 232],
        [-14, oy + 262],
      ],
      r,
      20,
      1.6,
    );
    return (
      rect(X0, oy + Y0, X1 - X0, Y1 - Y0, C.woodLight) +
      line(grain, 2, INK, { opacity: '.1' }) +
      line(seams, 2.6, INK, { opacity: '.3' }) +
      soft(blob(320, oy + 460, 280, 230, 6, r, 6), CREAM, { opacity: '.5' }) +
      dust +
      hard(towel, 5) +
      shape(towel, CREAM, 3.2) +
      line(
        `M-22,${oy + 110}L4,${oy + 252}M2,${oy + 106}L28,${oy + 248}M120,${oy + 88}L148,${oy + 232}`,
        5,
        RED,
      ) +
      hard(slab, 6) +
      shape(slab, C.board, 3.4) +
      ring(204, oy + 370, 10, C.woodLight, 2.8) +
      line(`M236,${oy + 356}q80,-6 180,-4M214,${oy + 540}q110,6 220,-6`, 2, INK, {
        opacity: '.16',
      }) +
      line(`M250,${oy + 530}l50,-8M370,${oy + 350}l40,5`, 1.8, INK, { opacity: '.3' }) +
      line(`M560,${oy + 710}L660,${oy + 810}`, 26) +
      line(`M560,${oy + 710}L660,${oy + 810}`, 19, C.ironDark) +
      ring(654, oy + 804, 5, C.woodLight, 2.2) +
      hard(ellipse(r, 500, oy + 650, 86, 86, 1.4, 30), 6) +
      shape(ellipse(r, 500, oy + 650, 86, 86, 1.4, 30), C.ironDark, 3.4) +
      shape(ellipse(r, 500, oy + 650, 70, 70, 1.2, 30), C.dark, 2.8) +
      line(`M448,${oy + 620}q8,-30 40,-40`, 5, '#FFFFFF', { opacity: '.2' }) +
      group(dot(500, oy + 650, 68, C.ember, { opacity: '.3' }), 'opacity="var(--pande, 0)"')
    );
  };

  const clockHands = () => ({
    hour: line('M0,5L0,-18', 5),
    minute: line('M0,6L0,-28', 3.4) + dot(0, 0, 4, ORANGE, { stroke: INK, 'stroke-width': '2' }),
    pointer: shape('M-4,6L-2.6,-17L2.6,-17L4,6Z', ORANGE, 2.2) + dot(0, 0, 3, INK),
  });

  return { boardPage, clockHands };
};
