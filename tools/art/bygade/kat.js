'use strict';

module.exports = kit => {
  const { INK, CHEESE, soft, dot } = kit;
  const FUR = '#3A2A20';

  const head = () =>
    soft('M2.5,14L3,1.5L7.5,6.5H12.5L16.5,0.8L18,14Q18,21 10.2,21Q2.5,21 2.5,14Z', FUR);

  const eyes = () =>
    dot(6.8, 13, 2.2, CHEESE) +
    dot(13.6, 13, 2.2, CHEESE) +
    soft('M6.3,11.4H7.3V14.8H6.3ZM13.1,11.4H14.1V14.8H13.1Z', INK);

  return [
    ['kat-hoved', '0 0 21 22', head, true],
    ['kat-oejne', '0 0 21 22', eyes, true],
  ];
};
