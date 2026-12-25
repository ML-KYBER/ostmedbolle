export const oneDecimal = value => value.toFixed(1).replace('.', ',');

export const wholeNumber = value => Math.round(value).toLocaleString('da-DK');

export const longDate = date =>
  new Date(`${date}T12:00:00`).toLocaleDateString('da-DK', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });

export const joinWithAnd = words =>
  words.length > 1 ? `${words.slice(0, -1).join(', ')} og ${words.at(-1)}` : words[0];

export const capitalise = word => word[0].toUpperCase() + word.slice(1);
