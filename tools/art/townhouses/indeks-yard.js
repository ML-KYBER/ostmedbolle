export default env => {
  const {
    num,
    peak,
    piece,
    line,
    ring,
    CHEESE,
    ORANGE,
    shape,
    poly,
    top,
    LIFT,
    drawn,
    r,
    PINK,
    dot,
    CREAM,
    INK,
    CRUMB,
    CRUST,
  } = env;

  const vane = (() => {
    const zig = `M132,${num(peak - 32)}L146,${num(peak - 44)}L158,${num(peak - 36)}L182,${num(peak - 56)}`;
    return (
      piece(
        'stang',
        line(`M160,${num(peak + 2)}L160,${num(peak - 40)}`, 4) +
          ring(160, peak - 6, 4.6, CHEESE, 2.4),
        { o: [160, peak] },
      ) +
      piece(
        'fane',
        line(zig, 8.4) +
          line(zig, 4.4, ORANGE) +
          shape(
            poly([
              [189.7, peak - 62.4],
              [186.5, peak - 50.6],
              [177.5, peak - 61.4],
            ]),
            ORANGE,
            2.6,
          ) +
          ring(160, peak - 40, 4.4, CHEESE, 2.4),
        { o: [160, peak - 40] },
      )
    );
  })();

  const basket = (() => {
    const y = top - 56;
    return (
      line(`M160,${num(y - LIFT - 2)}V${num(y)}`, 2.4) +
      line(`M182,${num(y + 17)}L191,${num(y + 22)}`, 2) +
      shape(
        drawn(
          [
            [188, y + 20],
            [214, y + 16],
            [218, y + 43],
            [192, y + 47],
          ],
          r,
          9,
          0.7,
        ),
        PINK,
        2.6,
      ) +
      dot(195, y + 25, 2.8, CREAM) +
      line(`M197,${num(y + 33.5)}l14,-2M198,${num(y + 40)}l9,-1.3`, 2.2, INK, { opacity: '.55' }) +
      shape(`M143,${num(y + 15)}a8.5,8.5 0 0 1 17,0Z`, CRUMB, 2.4) +
      shape(`M159,${num(y + 15)}a8.5,8.5 0 0 1 17,0Z`, CRUMB, 2.4) +
      line(`M141,${num(y + 15)}Q160,${num(y - 19)} 179,${num(y + 15)}`, 3.2) +
      shape(
        drawn(
          [
            [137, y + 14],
            [183, y + 14],
            [178, y + 42],
            [142, y + 42],
          ],
          r,
          10,
          0.8,
        ),
        CRUST,
        3,
      ) +
      line(`M141,${num(y + 23)}h38M143,${num(y + 32)}h34`, 2.2, INK, { opacity: '.4' })
    );
  })();

  return { vane, basket };
};
