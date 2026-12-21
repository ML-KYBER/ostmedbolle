'use strict';

module.exports = kit => {
  const { INK, ORANGE, curve, oval, shape, soft, line, dot, ring } = kit;

  const body = () =>
    shape('M29,15L41,10L40,20L30,21Z', '#5E6670', 1.8) +
    shape(curve(oval(22, 17, 12, 7.4, 20)), '#A7B0BA', 2) +
    soft('M10,14Q14,10 17,13Q15,18 11,18Z', '#6FB59B', { opacity: '.9' }) +
    soft('M11,17Q14,16 16,18Q13,20 11,19Z', '#9C7BC4', { opacity: '.8' }) +
    ring(9, 10, 5.2, '#A7B0BA', 2) +
    dot(7.6, 9.2, 1.6, ORANGE) +
    dot(7.6, 9.2, 0.6, INK) +
    shape('M4.4,9.6L0.8,11.6L4.4,12.6Z', '#5A4A42', 1.2) +
    line('M22,24L25,27M27,23.4L30,26', 1.6, '#E8838F');

  const wing = () =>
    shape('M14,16Q14,2 25,-9Q33,2 30,17Q22,20 14,16Z', '#8C96A2', 1.8) +
    line('M21,2L21,13M26,-1L26,13', 1.6, '#3B414A', { opacity: '.7' });

  return [
    ['due-flugt', '0 0 40 32', body, true],
    ['due-vinge', '0 0 40 32', wing, true],
  ];
};
