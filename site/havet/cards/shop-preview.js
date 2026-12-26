import { built, sea } from '../game/state.js';
import { boatLayers, SEAT } from '../quay/boat.js';
import { createHero } from '../quay/hero.js';
import { wornHat } from '../../assets/js/kiosk/hats.js';
import { drawing, el } from './dom.js';

const HARBOUR = {
  lygter: ['kaj', 'lygter-1'],
  baenk: ['kaj', 'baenk-hav'],
  flag: ['kaj', 'flag'],
  ostebod: ['kaj', 'ostebod'],
  statue: ['kaj', 'statue'],
};

const percent = (value, whole) => `${(value / whole) * 100}%`;

export const createPreview = () => {
  const boat = el('div', { class: 'butik-baad' });
  const harbour = el('div', { class: 'butik-kaj' });
  const node = el('div', { class: 'butik-vindue', 'aria-hidden': 'true' }, boat, harbour);
  const hero = createHero(wornHat());
  Object.assign(hero.node.style, {
    left: percent(SEAT.x, 340),
    top: percent(SEAT.y, 330),
    width: percent(SEAT.width, 340),
    height: percent(SEAT.height, 330),
  });

  const draw = () => {
    const { back, front } = boatLayers(sea().wear);
    boat.replaceChildren(...back, hero.node, ...front);
    harbour.replaceChildren(...[...built()].map(id => drawing(...HARBOUR[id], `butik-kaj-${id}`)));
  };
  draw();
  return { node, draw };
};
