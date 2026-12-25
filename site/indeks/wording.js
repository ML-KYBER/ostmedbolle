export const sideOf = interval => {
  if (!interval) return null;
  if (interval.lower > 1) return 1;
  return interval.upper < 1 ? -1 : 0;
};

export const COMPARED = { 1: 'mere end', 0: 'omtrent som', '-1': 'mindre end' };

export const capital = text => text.charAt(0).toUpperCase() + text.slice(1);

export const markPending = (node, pending) => node.classList.toggle('venter', pending);
