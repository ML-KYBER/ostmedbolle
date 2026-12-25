export default env => {
  const {
    LAMP,
    drawn,
    ink,
    PALE,
    soft,
    num,
    EDGE,
    WALL,
    box,
    stroke,
    ROOF,
    RED,
    STONE,
    FOAM,
    GLOW,
    PANE,
    WATER,
    TIMBER,
    SHORE,
    TIMBER_DARK,
    GROUND,
    CHEESE,
    CHEESE_DARK,
    BREAD,
    BREAD_DARK,
  } = env;

  const lighthouse = r => {
    const [x] = LAMP;
    const side = level => 21 + (level - 470) * 0.062;
    const band = (a, b) =>
      soft(
        `M${num(x - side(a))},${a}H${num(x + side(a))}L${num(x + side(b))},${b}H${num(x - side(b))}Z`,
        RED,
      );
    const tower = drawn(
      [
        [x - side(470), 470],
        [x + side(470), 470],
        [x + side(696), 696],
        [x - side(696), 696],
      ],
      r,
      34,
      0.8,
    );
    return (
      ink(tower, PALE) +
      band(502, 540) +
      band(578, 618) +
      band(656, 694) +
      soft(
        `M${x + 7},472H${num(x + side(470) - 1)}L${num(x + side(694) - 1)},694H${x + 14}Z`,
        EDGE,
      ).replace('/>', ' opacity=".14"/>') +
      `<path d="${tower}" fill="none" stroke="${EDGE}" stroke-width="3"/>` +
      ink(`M${x - 7},562v-10a7,7 0 0 1 14,0v10Z`, WALL, 2.4) +
      ink(`M${x - 7},641v-10a7,7 0 0 1 14,0v10Z`, WALL, 2.4) +
      ink(box(x - 17, 414, x + 17, 460, r, 20, 0.6), 'var(--havn-lampe, #FFE27F)', 2.8) +
      stroke(`M${x - 6},415V459M${x + 6},415V459`, 2) +
      ink(box(x - 30, 458, x + 30, 471, r, 20, 0.8), ROOF, 2.8) +
      stroke(
        `M${x - 30},458V442M${x + 30},458V442M${x - 30},443H${x - 18}M${x + 18},443H${x + 30}`,
        2.4,
      ) +
      ink(`M${x - 25},416Q${x - 8},404 ${x},384Q${x + 8},404 ${x + 25},416Z`, RED, 2.8) +
      stroke(`M${x},384V372`, 3) +
      ink(
        drawn(
          [
            [x - 122, 716],
            [x - 84, 698],
            [x - 40, 684],
            [x + 6, 690],
            [x + 48, 682],
            [x + 88, 698],
            [x + 126, 716],
          ],
          r,
          24,
          2,
        ),
        STONE,
      ) +
      stroke(`M${x - 74},704q16,-8 30,-6M${x + 30},700q18,-6 34,2`, 2.2) +
      stroke(`M${x - 134},718q14,-9 28,0t28,0M${x + 74},719q14,-9 28,0t28,0`, 3.4, FOAM)
    );
  };

  const ray = () =>
    `<path d="M0,-5L430,-58Q446,0 430,58L0,5Z" fill="${GLOW}" opacity="var(--havn-straale-styrke, .5)"/><path d="M0,-3L430,-26Q436,0 430,26L0,3Z" fill="${GLOW}" opacity="var(--havn-straale-styrke, .5)"/>`;

  const masts = () => {
    const mast = (x, top, foot) =>
      stroke(`M${x},${top + 8}L${x - 50},${foot}M${x},${top + 8}L${x + 48},${foot}`, 1.8) +
      stroke(`M${x},${foot}V${top}`, 6) +
      stroke(`M${x},${foot - 2}V${top + 2}`, 2.4, TIMBER) +
      ink(`M${x + 3},${top}l27,8l-27,9Z`, RED, 2.2);
    return (
      mast(562, 520, 734) +
      ink('M548,714H584L590,734H542Z', PALE, 2.4) +
      soft('M554,719H564V728H552ZM570,719H580L583,728H570Z', PANE) +
      ink('M500,728Q556,740 612,729L598,764H518Z', RED, 2.6) +
      soft('M505,739Q556,750 607,740L605,746Q556,756 508,746Z', PALE) +
      mast(668, 548, 738) +
      ink('M612,734Q664,745 728,733L712,768H628Z', PALE, 2.6) +
      soft('M618,746Q664,756 722,745L719,752Q664,762 621,752Z', WATER[2]) +
      stroke('M506,767q12,-7 24,0t24,0 24,0 24,0M618,771q12,-7 24,0t24,0 24,0 24,0', 3, FOAM)
    );
  };

  const jetty = r => {
    const posts = [526, 606, 686];
    return (
      posts.map(x => ink(box(x, 786, x + 17, GROUND + 8, r, 26, 0.8), TIMBER_DARK, 2.8)).join('') +
      ink(box(506, 772, SHORE + 20, 792, r, 40, 1.2), TIMBER, 3) +
      stroke(Array.from({ length: 7 }, (_, i) => `M${534 + i * 32},775V790`).join(''), 1.8).replace(
        '/>',
        ' opacity=".45"/>',
      ) +
      ink(box(514, 746, 528, 773, r, 12, 0.6), TIMBER_DARK, 2.6) +
      posts.map(x => stroke(`M${x - 9},${828}q9,-7 18,0t18,0`, 3, FOAM)).join('')
    );
  };

  const boat = () => {
    const sail =
      'M428,540Q428,533 422,537Q378,612 326,682Q320,692 332,694L418,702Q428,703 428,695Z';
    return (
      stroke('M436,718V528', 8.4) +
      stroke('M436,716V530', 4, TIMBER_DARK) +
      stroke('M436,540L508,700', 2.2) +
      ink(sail, CHEESE) +
      soft(
        'M418,546L426.500,540V695Q426,701 418,700.500L408,699Q420,680 420,630Q421,580 418,546Z',
        CHEESE_DARK,
      ) +
      [
        [398, 668, 13],
        [360, 676, 9],
        [404, 622, 10],
        [376, 640, 6],
        [410, 582, 6.4],
      ]
        .map(
          ([x, y, a]) =>
            `<circle cx="${x}" cy="${y}" r="${a}" fill="${CHEESE_DARK}" stroke="${EDGE}" stroke-width="2.4"/>`,
        )
        .join('') +
      ink('M440,530Q458,524 472,534T500,540L490,547L501,556Q480,552 466,553T440,554Z', RED, 2.6) +
      ink('M300,706Q306,770 376,774H470Q522,770 540,700Q420,738 300,706Z', BREAD) +
      soft('M310,738Q328,770 376,772.500H470Q508,769 524,738Q424,764 310,738Z', BREAD_DARK) +
      ink(
        'M298,704Q306,722 318,722Q328,724 332,736Q338,744 344,732Q350,724 368,728Q382,730 388,744Q396,752 400,738Q410,728 432,730Q444,730 450,742Q456,750 462,734Q476,726 494,722Q502,736 508,726Q514,716 530,714L538,702Q420,736 298,704Z',
        CHEESE,
        2.4,
      ) +
      ink(
        'M292,700Q294,690 306,693Q420,718 530,686Q544,684 544,694Q542,702 534,704Q420,737 300,710Q290,708 292,700Z',
        BREAD,
        2.8,
      ) +
      [312, 344, 378, 414, 450, 484, 516]
        .map(
          (x, i) =>
            `<ellipse cx="${x}" cy="${[702, 708, 712, 713, 711, 706, 698][i]}" rx="5" ry="2.600" fill="${PALE}" stroke="${EDGE}" stroke-width="1.200"/>`,
        )
        .join('') +
      stroke('M284,772q14,-9 28,0t28,0 28,0 28,0 28,0 28,0 28,0 28,0 28,0', 4.4, FOAM)
    );
  };

  return { boat, ray, lighthouse, masts, jetty };
};
