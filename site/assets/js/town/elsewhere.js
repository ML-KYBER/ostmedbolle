const root = document.documentElement;

/** Everything that can have the screen instead of the town, by the class it sets on the page. */
export const ELSEWHERE = [
  'velkomst',
  'kort',
  'playing',
  'in-space',
  'privat-ind',
  'afgrund-ind',
  'snuppet',
  'husintro',
];

export const showing = name => root.classList.contains(name);
