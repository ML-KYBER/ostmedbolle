export const PALETTE = { orange: '#FF632C', cream: '#F9F3E8', cheese: '#FFB43F', ink: '#2B1D14' };
const PATTERNS = ['horizontalStripes', 'verticalStripes', 'cross', 'diagonal', 'chevron'];
const EMBLEMS = ['bun', 'cheese', 'initial'];

const FIELD_COLOURS = ['orange', 'cream', 'cheese'];
const ORDERS = [
  [0, 1, 2],
  [0, 2, 1],
  [1, 0, 2],
  [1, 2, 0],
  [2, 0, 1],
  [2, 1, 0],
];

// Not the shared hash: another one would give every district another flag.
const flagNumber = text => {
  let hash = 2166136261;
  for (const char of text) {
    hash ^= char.codePointAt(0);
    hash = Math.imul(hash, 16777619) >>> 0;
  }
  hash ^= hash >>> 15;
  hash = Math.imul(hash, 2246822519) >>> 0;
  hash ^= hash >>> 13;
  return hash >>> 0;
};

export function flagDesign(name) {
  const hash = flagNumber(name);
  const order = ORDERS[Math.floor(hash / 7) % ORDERS.length];
  return {
    pattern: PATTERNS[hash % PATTERNS.length],
    emblem: EMBLEMS[Math.floor(hash / 41) % EMBLEMS.length],
    colours: order.map(index => FIELD_COLOURS[index]),
    initial: [...name.trim()][0]?.toLocaleUpperCase('da') ?? '?',
  };
}

export const designKey = design =>
  [
    design.pattern,
    design.emblem,
    ...design.colours,
    design.emblem === 'initial' ? design.initial : '',
  ].join('/');
