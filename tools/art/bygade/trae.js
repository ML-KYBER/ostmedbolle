'use strict';
const shared = require('./dele.js');

module.exports = kit => {
  const { INK, WOOD, num, seeded, box, shape, soft, line, blob } = kit;
  const { LEAF_MID, LEAF_LIGHT, SHADE, rect, tint, marks, shadow } = shared(kit);
  const CROWN = `var(--ting-krone, ${LEAF_MID})`;
  const LIGHT = `var(--ting-krone-lys, ${LEAF_LIGHT})`;
  const TIMBER = `var(--ting-trae, ${WOOD})`;

  const parts = () => {
    const r = seeded(853);
    const crown = blob(92, 86, 80, 74, 7, r);
    const back = shape(box(70, 213, 114, 221, r, 18, 0.7), TIMBER, 2.8);
    const trunk = shape(box(84, 130, 100, 256, r, 22, 1), TIMBER, 3.4);
    const light = soft(blob(68, 60, 34, 24, 5, r, 1), LIGHT, { opacity: '.55' });
    const seat = shape(box(66, 223, 118, 233, r, 18, 0.7), TIMBER, 3);
    return {
      base:
        shadow(crown + rect(84, 140, 100, 256), 6, 6) +
        back +
        tint(rect(71.4, 214.4, 112.6, 219.6), SHADE, 0.24) +
        trunk +
        marks('M89,160L90,206M96,150L95,180', INK, 0.3, 1.8) +
        line('M71,234V254M113,234V254', 4.4) +
        seat +
        marks('M68,228H116', INK, 0.3, 1.8),
      top:
        shape(crown, CROWN, 3.6) +
        light +
        marks('M52,96q6,-6 12,0M108,64q6,-6 12,0M120,112q6,-6 12,0M76,126q6,-6 12,0', INK, 0.3),
    };
  };
  const draw = () => parts().base;
  const top = () => parts().top;

  return [
    ['trae-baenk', '0 0 184 262', draw, false],
    ['trae-krone', '0 0 184 262', top, false],
  ];
};
