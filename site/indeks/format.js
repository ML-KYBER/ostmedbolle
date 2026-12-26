import { longDate, oneDecimal, withComma } from '../assets/js/core/text.js';

export const kroner = value => {
  if (Number.isInteger(value)) return `${value}`;
  if (Number.isInteger(value * 2)) return oneDecimal(value);
  return `${Math.round(value)}`;
};

export const kr = value => `${kroner(value)}\u00a0kr.`;

export const decimal = (value, digits = 1) => {
  const text = withComma(Math.abs(value).toFixed(digits));
  return `${value < 0 && Number(text.replace(',', '.')) !== 0 ? '−' : ''}${text}`;
};

export const whole = value => {
  const rounded = Math.round(value);
  return `${rounded < 0 ? '−' : ''}${Math.abs(rounded)}`;
};

export const percentChange = ratio => (ratio - 1) * 100;

export const share = value => `${Math.round(value * 100)}\u00a0%`;

const monthAndYear = month =>
  new Date(`${month}-15T12:00:00`).toLocaleDateString('da-DK', { month: 'long', year: 'numeric' });

export const date = text => (text.length === 7 ? monthAndYear(text) : longDate(text));

export const shortDate = text =>
  new Date(`${text}T12:00:00`).toLocaleDateString('da-DK', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });

export const periodName = years =>
  years.length > 1 ? `${years[0]} til ${years.at(-1)}` : `${years[0]}`;

export const direction = value => {
  if (value > 0) return '▲';
  return value < 0 ? '▼' : '';
};
