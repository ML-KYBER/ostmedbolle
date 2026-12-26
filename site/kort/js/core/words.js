/** Numbers and names as the map writes them. */

import { capitalise, oneDecimal } from '../../../assets/js/core/text.js';
import { MONTHS } from '../../../assets/js/core/day.js';

export const formatPrice = amount => `${Math.round(amount)} kr.`;

export const formatDistance = meters =>
  meters < 1000 ? `${Math.round(meters / 10) * 10}\u00a0m` : `${oneDecimal(meters / 1000)}\u00a0km`;

export const formatLongDistance = meters =>
  meters < 100000
    ? formatDistance(meters)
    : `${Math.round(meters / 1000).toLocaleString('da')}\u00a0km`;

export const monthName = (round, capitalised) => {
  const name = MONTHS[+round.slice(5) - 1];
  return capitalised ? capitalise(name) : name;
};

export const nextMonthName = round => MONTHS[+round.slice(5) % 12];

export const formatPlaceCount = count => `${count} ${count === 1 ? 'sted' : 'steder'}`;

export const formatVoteCount = count => `${count} ${count === 1 ? 'stemme' : 'stemmer'}`;

export const normalizeSearchText = text =>
  text
    .toLocaleLowerCase('da')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/æ/g, 'ae')
    .replace(/ø/g, 'o');
