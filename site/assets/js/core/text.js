export const withComma = value => String(value).replace('.', ',');

export const oneDecimal = value => withComma(value.toFixed(1));

export const wholeNumber = value => Math.round(value).toLocaleString('da-DK');

export const priceText = price => (price == null ? 'ikke oplyst' : `${withComma(price)} kr.`);

export const longDate = isoDate =>
  new Date(`${isoDate}T12:00:00`).toLocaleDateString('da-DK', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });

export const joinWithAnd = words =>
  words.length > 1 ? `${words.slice(0, -1).join(', ')} og ${words.at(-1)}` : (words[0] ?? '');

export const capitalise = text => text.charAt(0).toUpperCase() + text.slice(1);

/** The last word is tied to the one before it, so it never stands alone on a line. */
export const tieLastWord = text => text.replace(/ (\S+)$/, '\u00a0$1');
