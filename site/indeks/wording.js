export const sideOf = interval => {
  if (!interval) return null;
  if (interval.lower > 1) return 1;
  return interval.upper < 1 ? -1 : 0;
};

export const COMPARED = { 1: 'mere end', 0: 'omtrent som', '-1': 'mindre end' };

export const markPending = (node, pending) => node.classList.toggle('venter', pending);
