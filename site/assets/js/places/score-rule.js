/** BMO's rule: the bun counts most, and grades far apart cost a little. */

const spread = grades => Math.max(...grades) - Math.min(...grades);

/** The hair that is added makes a score that ends in exactly 5 round up, as it does on paper. */
const roundHalfUp = value => Math.floor(value * 10 + 0.5 + 1e-9) / 10;

export const weighBun = ({ bolle, ost, smor }) =>
  (ost * 2 + bolle * 3 + smor) / 6 - spread([bolle, ost, smor]) / 12;

export const bmoScore = grades => roundHalfUp(weighBun(grades));

/** The same with the coffee and the sweet thing beside it. */
export const kitScore = ({ bolle, ost, smor, kaffe, sodt }) =>
  roundHalfUp(
    (sodt * 2 + kaffe + ost * 2 + bolle * 3 + smor) / 9 -
      spread([bolle, ost, smor, kaffe, sodt]) / 18,
  );
