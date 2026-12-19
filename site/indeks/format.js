export const kroner = value =>
  Number.isInteger(value)
    ? `${value}`
    : Number.isInteger(value * 2)
      ? value.toFixed(1).replace('.', ',')
      : `${Math.round(value)}`;

export const kr = value => `${kroner(value)}\u00a0kr.`;

export const decimal = (value, digits = 1) => {
  const text = Math.abs(value).toFixed(digits).replace('.', ',');
  return `${value < 0 && Number(text.replace(',', '.')) !== 0 ? '−' : ''}${text}`;
};

export const whole = value => {
  const rounded = Math.round(value);
  return `${rounded < 0 ? '−' : ''}${Math.abs(rounded)}`;
};

export const percentChange = ratio => (ratio - 1) * 100;

export const share = value => `${Math.round(value * 100)}\u00a0%`;

export const date = text =>
  new Date(`${text.length === 7 ? `${text}-15` : text}T12:00:00`).toLocaleDateString(
    'da-DK',
    text.length === 7
      ? { month: 'long', year: 'numeric' }
      : { day: 'numeric', month: 'long', year: 'numeric' },
  );

export const shortDate = text =>
  new Date(`${text}T12:00:00`).toLocaleDateString('da-DK', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });

export const listOf = items =>
  items.length > 1 ? `${items.slice(0, -1).join(', ')} og ${items.at(-1)}` : (items[0] ?? '');

export const periodName = years =>
  years.length > 1 ? `${years[0]} til ${years.at(-1)}` : `${years[0]}`;

export const direction = value => (value > 0 ? '▲' : value < 0 ? '▼' : '');
