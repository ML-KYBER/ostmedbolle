export const formatDecimal = (value, decimals = 1) => value.toFixed(decimals).replace('.', ',');

export const formatScore = value => formatDecimal(value, 1);

export const formatPrice = value =>
  `${Number.isInteger(value) ? value : formatDecimal(value, 1)} kr.`;

export const formatNumber = (value, decimals = 0) =>
  value.toLocaleString('da-DK', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });

export const changeParts = change => {
  if (change == null) return { direction: 'ingen', text: 'nyt', arrow: '' };
  if (change > 0) return { direction: 'op', text: formatScore(change), arrow: '▲' };
  if (change < 0) return { direction: 'ned', text: formatScore(-change), arrow: '▼' };
  return { direction: 'lige', text: 'uændret', arrow: '' };
};

export const changeLabel = change => {
  const { arrow, text } = changeParts(change);
  return arrow ? `${arrow} ${text}` : text;
};

export const placeUrl = slug => `/kort/#${slug}`;

export const foldText = text => text.toLocaleLowerCase('da').normalize('NFD').replace(/[̀-ͯ]/g, '');
