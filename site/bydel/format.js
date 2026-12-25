export const formatKurs = value => value.toFixed(1).replace('.', ',');

export const formatKr = value =>
  `${Number.isInteger(value) ? value : value.toFixed(1).replace('.', ',')} kr.`;

export const placeUrl = slug => `/kort/#${slug}`;
