export const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

export const finePointer = matchMedia('(pointer: fine)').matches;

export const BUN_ASPECT = 0.71;
export const SPRITE_WIDTH = 280;
export const SPRITE_HEIGHT = Math.round(SPRITE_WIDTH * BUN_ASPECT);
export const INK = '#2B1D14';

export const BREAD_COLORS = ['#D9A066', '#C98443', '#F3D9A4', '#FFB43F'];
export const ASH_COLORS = ['#3B2A20', '#5A4636', '#7A6A5C'];
export const GOLD_COLORS = ['#FFD54A', '#FFB43F', '#FFF1B8', '#E8A21A'];

/** The drawings of the crown's theft; the chase borrows the police from them. */
export const HEIST_SHEET = 'assets/heist.svg?v=117';

export const wideLayout = matchMedia('(min-width: 64rem) and (hover: hover) and (pointer: fine)');

export const compactLayout = matchMedia(
  '(max-width: 40rem), (max-height: 30rem) and (pointer: coarse)',
);
