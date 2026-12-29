import * as H from '../sea/hand.js';

const { C, INK } = H;
const { drawn, faint, line, num, rod, seeded, shape, soft, tint } = H;

const WATER = 392;
const FOAM = 'var(--skum, #FFFDF6)';
const DEEP = 'var(--vand-for, #2F86C4)';

const pole = (r, x, top, lean, wide = 34) => {
  const foot = x + lean;
  return (
    shape(
      drawn(
        [
          [x, top],
          [x + wide, top - 3],
          [foot + wide, WATER + 18],
          [foot, WATER + 18],
        ],
        r,
        44,
        1.8,
      ),
      C.woodMid,
      3.8,
    ) +
    tint(
      `M${x + wide * 0.62},${top + 2}L${x + wide - 2},${top}L${foot + wide - 2},${WATER}H${num(foot + wide * 0.6)}Z`,
      INK,
      0.2,
    ) +
    shape(H.egg(r, x + wide / 2, top, wide * 0.55, 8), C.woodLight, 3.4) +
    faint(`M${x + 9},${top + 26}q3,40 1,80M${x + 16},${top + 60}q2,30 0,56`, 2.2, 0.3) +
    tint(
      `M${foot + 1},${WATER - 62}q9,-7 17,1t${wide - 19},-2V${WATER}H${foot + 1}Z`,
      C.leafDark,
      0.75,
    )
  );
};

/** Three poles bound together, standing in the water nearest to us. */
const poles = () => {
  const r = seeded(7411);
  const rope = y =>
    rod(`M26,${y}Q82,${y + 13} 140,${y - 1}`, 5.4, C.rope) +
    rod(`M27,${y + 13}Q82,${y + 26} 139,${y + 12}`, 5.4, C.rope);
  const surface = `M-10,${WATER}q12,-10 24,0t24,0t24,0t24,0t24,0t24,0t24,0t24,0`;
  return (
    pole(r, 34, 66, -22) +
    pole(r, 96, 52, 20) +
    pole(r, 62, 18, 2, 40) +
    rope(140) +
    soft(`${surface}V420H-10Z`, DEEP) +
    line(surface, 5, FOAM)
  );
};

export default [['paele', '0 0 166 420', poles, true]];
