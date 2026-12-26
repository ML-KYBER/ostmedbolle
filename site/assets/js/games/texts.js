import { finePointer } from '../front/config.js';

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
