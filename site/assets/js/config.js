export const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

export const finePointer = matchMedia('(pointer: fine)').matches;

export const BUN_ASPECT = 0.71,
  SPRITE_WIDTH = 280,
  SPRITE_HEIGHT = Math.round(SPRITE_WIDTH * BUN_ASPECT),
  INK = '#2B1D14',
  SCORE_API = 'api/score.php';

export const BREAD_COLORS = ['#D9A066', '#C98443', '#F3D9A4', '#FFB43F'],
  ASH_COLORS = ['#3B2A20', '#5A4636', '#7A6A5C'],
  GOLD_COLORS = ['#FFD54A', '#FFB43F', '#FFF1B8', '#E8A21A'];

export const DISCO_COLORS = [
    [255, 62, 165],
    [46, 230, 255],
    [182, 255, 59],
    [255, 213, 74],
    [155, 92, 255],
    [255, 138, 31],
  ],
  DISCO_SECONDS = 10;

export const ASSET_VERSION = '116';

export const GAME_TEXTS = {
  fang: {
    lead: 'Du fangede',
    one: 'bolle',
    many: 'boller',
    hint: 'Fang bollerne på tallerkenen.<br>Tryk de brændte væk.<br>Guld giver +5.',
  },
  slange: {
    lead: 'Slangen spiste',
    one: 'ost',
    many: 'oste',
    hint:
      (finePointer ? 'Styr med piletasterne.' : 'Swipe for at styre.') +
      '<br>Spis osten, guld giver +5.<br>Undgå kanten og de brændte.',
  },
  ost: {
    lead: 'Du stablede',
    one: 'skive',
    many: 'skiver',
    hint: 'Tryk for at lægge skiven.<br>Det, der stikker ud, falder af.<br>Ramt plet giver +2.',
  },
  vende: { lead: 'Du fik', one: 'point', many: 'point', hint: '' },
  brud: {
    lead: 'Du fik',
    one: 'point',
    many: 'point',
    hint:
      (finePointer
        ? 'Styr tallerkenen med musen.<br>Klik for at sende bollen.'
        : 'Træk for at styre tallerkenen.<br>Tryk for at sende bollen.') +
      '<br>Knus alle osteklodser.',
  },
  flugt: {
    lead: 'Du nåede',
    one: 'meter',
    many: 'meter',
    hint:
      (finePointer ? 'Mellemrum for at hoppe.' : 'Tryk for at hoppe.') +
      '<br>Hold for at hoppe højere.',
    full: true,
    back: 'Hjem til byen',
  },
};

export const wideLayout = matchMedia('(min-width: 64rem) and (hover: hover) and (pointer: fine)');

export const compactLayout = matchMedia(
  '(max-width: 40rem), (max-height: 30rem) and (pointer: coarse)',
);
