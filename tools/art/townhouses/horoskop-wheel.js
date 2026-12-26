export default env => {
  const {
    eave,
    ring,
    CHEESE,
    DEEP,
    GLYPHS,
    GLASS,
    soft,
    num,
    INK,
    line,
    dot,
    CREAM,
    shape,
    box,
    ground,
    r,
    wallFill,
    tint,
    rect,
    SHADE,
    top,
    marks,
    drawn,
    roofFill,
  } = env;

  const wheel = (() => {
    const cx = 160;
    const cy = eave - 2;
    return (
      ring(cx, cy, 46, CHEESE, 3.2) +
      ring(cx, cy, 41, DEEP, 2.6) +
      GLYPHS.map((glyph, i) => {
        const turn = ((i * 30 - 75) * Math.PI) / 180;
        return line(
          `M${num(cx + 32.5 * Math.cos(turn))},${num(cy + 32.5 * Math.sin(turn))}${glyph}`,
          2.2,
          CREAM,
        );
      }).join('') +
      ring(cx, cy, 24, GLASS, 3) +
      soft(
        `M${cx - 11},${num(cy + 21.5)}Q${cx - 13},${num(cy + 5)} ${cx - 6},${num(cy + 1)}L${cx - 8},${num(cy - 14)}L${cx - 2},${num(cy - 9)}H${cx + 2}L${cx + 8},${num(cy - 14)}L${cx + 6},${num(cy + 1)}Q${cx + 13},${num(cy + 5)} ${cx + 11},${num(cy + 21.5)}Z`,
        INK,
      ) +
      line(`M${cx + 9},${num(cy + 19)}q9,-1 8,-10`, 3.6) +
      dot(cx - 3.2, cy - 4.5, 1.7, CHEESE) +
      dot(cx + 3.2, cy - 4.5, 1.7, CHEESE)
    );
  })();

  const face = side => {
    const inner = side < 0 ? 14 : 306;
    const outer = side < 0 ? -38 : 358;
    const x1 = Math.min(inner, outer);
    const x2 = Math.max(inner, outer);
    const cx = (x1 + x2) / 2;
    return (
      shape(box(x1, eave - 2, x2, ground, r, 44, 1.4), wallFill, 3.4) +
      (side > 0 ? tint(rect(x1 + 1.5, eave, x2 - 1.5, ground - 1.5), SHADE, 0.16) : '') +
      tint(rect(x1 + 1.5, top + 374, x2 - 1.5, ground - 1.5), SHADE, 0.22) +
      marks(
        `M${num(cx - 9)},${num(top + 26)}V${num(top + 84)}M${num(cx + 9)},${num(top + 40)}V${num(top + 76)}M${num(cx + 9)},${num(top + 140)}V${num(top + 176)}M${num(cx - 9)},${num(top + 136)}V${num(top + 182)}`,
        SHADE,
        0.4,
        2.2,
      ) +
      shape(
        drawn(
          [
            [outer + side * 5, top - 3],
            [inner, top - 8],
            [inner, top + 16],
            [outer + side * 5, top + 19],
          ],
          r,
          18,
          0.9,
        ),
        roofFill,
        3.2,
      ) +
      soft(`M${num(cx - 17)},${num(top + 110)}a17,17 0 1 0 34,0a17,17 0 1 0 -34,0Z`, CREAM) +
      ring(cx, top + 110, 12, GLASS, 2.8) +
      line(`M${num(cx)},${num(top + 98)}v24M${num(cx - 12)},${num(top + 110)}h24`, 2.2)
    );
  };

  return { face, wheel };
};
