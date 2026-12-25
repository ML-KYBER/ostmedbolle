import { symbolUse } from '../game/art.js';
import { el } from '../cards/dom.js';
import { wornHat } from '../../assets/js/kiosk/hats.js';
import { BOAT_BOX, SEAT, boatLayers } from './boat.js';
import { FIGURE, createHero } from './hero.js';
import { CAPTAIN, GROUND } from './set.js';
import { poseOf } from './stops.js';

export const SEATED = {
  x: BOAT_BOX.x + SEAT.x + SEAT.width / 2,
  up: GROUND - (BOAT_BOX.y + SEAT.y + SEAT.height),
};

export const createActors = (layers, view, hat) => {
  const hero = createHero(hat),
    walker = el('div', { class: 'ting kaj-helt' }, hero.node),
    rider = createHero(hat),
    seat = el('div', { class: 'kaj-saede', hidden: true }, rider.node),
    boat = el('div', { class: 'kaj-baad' }),
    captain = el('div', { class: 'ting t-kaptajn' }, symbolUse('folk', 'kaptajn'));
  layers.folk.append(captain, walker);
  layers.baad.append(boat);
  view.put(captain, CAPTAIN);
  view.put(boat, BOAT_BOX);
  view.put(walker, { x: 0, y: GROUND - FIGURE.height, ...FIGURE });

  Object.assign(seat.style, {
    left: `${(SEAT.x / BOAT_BOX.width) * 100}%`,
    top: `${(SEAT.y / BOAT_BOX.height) * 100}%`,
    width: `${(SEAT.width / BOAT_BOX.width) * 100}%`,
    height: `${(SEAT.height / BOAT_BOX.height) * 100}%`,
  });

  let dressed = '';
  return {
    captain,
    walker,

    dress(wear) {
      const key = JSON.stringify(wear);
      if (key === dressed) return;
      dressed = key;
      const { back, front } = boatLayers(wear);
      boat.replaceChildren(...back, seat, ...front);
    },

    setHat(id = wornHat()) {
      hero.setHat(id);
      rider.setHat(id);
    },

    pose(id) {
      poseOf(captain, 'folk', id);
    },

    aboard(on) {
      seat.hidden = !on;
      walker.hidden = on;
    },

    paint({ x, up, facing, moving }) {
      const s = view.scale;
      walker.style.transform = `translate(${(x - FIGURE.width / 2) * s}px, ${-up * s}px) scaleX(${facing})`;
      walker.classList.toggle('gaar', moving && !up);
    },
  };
};
