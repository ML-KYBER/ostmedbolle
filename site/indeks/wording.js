export const sideOf = interval =>
  !interval ? null : interval.lower > 1 ? 1 : interval.upper < 1 ? -1 : 0;

export const COMPARED = { 1: 'mere end', 0: 'omtrent som', '-1': 'mindre end' };

export const capital = text => text.charAt(0).toUpperCase() + text.slice(1);

export const markPending = (node, pending) => node.classList.toggle('venter', pending);
