import { PARCH_DARK, PARCH_LIGHT } from '../street/castle-kit.js';
import * as H from '../sea/hand.js';

const { C, INK } = H;
const { box, line, num, rod, seeded, shape, soft, tint } = H;

const DEEP = 1000;
const FACE = [38, 88];
const WET = 96;

/** Where the planks stop and the town's own paving begins. */
const edge = () => {
  const r = seeded(7301);
  const [x1, x2] = FACE;
  const stones = Array.from({ length: 24 }, (_, i) => {
    const y = 22 + i * 40;
    const joint = i % 2 ? x1 + 18 : x1 + 32;
    return line(`M${x1 + 2},${num(y)}H${x2 - 2}M${joint},${num(y)}v40`, 2.4, INK, {
      opacity: '.32',
    });
  }).join('');
  const algae = `M${x1 + 2},${WET}q9,-7 17,0t16,-1t14,1V${WET + 14}q-8,8 -15,0t-16,2t-16,-1Z`;
  const rungs = Array.from({ length: 6 }, (_, i) => rod(`M10,${26 + i * 34}H34`, 4, C.stoneLight));
  return (
    shape(box(x1, 0, x2, DEEP, r, 40, 1.4), PARCH_DARK, 3.4) +
    tint(`M${x1 + 2},${WET + 6}H${x2 - 2}V${DEEP}H${x1 + 2}Z`, C.navy, 0.28) +
    stones +
    soft(algae, C.leafMid) +
    shape(box(x1 - 12, -2, x2 + 14, 22, r, 30, 1.2), PARCH_LIGHT, 3.4) +
    line(`M${x1 + 14},0V21M${x2 - 10},0V21`, 2.2, INK, { opacity: '.3' }) +
    rungs.join('') +
    rod(`M8,236V-28Q8,-40 20,-40H34V-6`, 4.4, C.orange) +
    rod(`M36,236V24`, 4.4, C.orange)
  );
};

const bollard = () => {
  const r = seeded(7307);
  return (
    shape('M16,60L18,24H44L46,60Z', C.iron, 3.4) +
    tint('M36,26H43L45,59H38Z', INK, 0.3) +
    shape(H.egg(r, 31, 18, 23, 12), C.iron, 3.4) +
    line('M18,14q6,-5 14,-4', 3.2, C.stoneLight) +
    rod('M15,40Q31,47 47,39', 4, C.rope) +
    rod('M15,48Q31,55 47,47', 4, C.rope)
  );
};

export default [
  ['kajkant', `0 0 110 ${DEEP}`, edge, true],
  ['pullert-kaj', '0 0 62 62', bollard, true],
];
