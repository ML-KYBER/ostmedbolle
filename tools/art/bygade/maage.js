'use strict';

module.exports = kit => {
  const { INK, CHEESE, shape, soft, line, dot } = kit;
  const BODY = 'var(--liv-maage, #FFFDF7)';
  const WING = 'var(--liv-vinge, #C9CED8)';
  const FAR = 'var(--liv-vinge-bag, #E3E6EC)';

  const draw = () =>
    shape('M62,31Q72,12 96,4Q92,20 78,33Z', FAR, 2.2) +
    soft('M96,4Q93,10 88,13L86,8Z', INK) +
    shape('M12,30L26,33L24,39L10,40Z', BODY, 2.2) +
    shape('M24,32Q50,26 78,30Q86,22 96,24Q104,27 102,34Q98,42 84,43Q54,48 24,39Z', BODY, 2.4) +
    shape('M101,30L114,33L101,36Z', CHEESE, 1.8) +
    dot(95, 29, 1.7, INK) +
    shape('M72,32Q52,22 40,8Q30,4 22,2Q30,18 46,34Z', WING, 2.4) +
    soft('M22,2Q30,4 37,7L31,13Q26,8 22,2Z', INK) +
    line('M44,20Q52,28 62,31', 1.6, INK, { opacity: '.35' });

  return [['maage', '0 0 120 50', draw, true]];
};
