import { symbolUse } from '../game/art.js';
import { el } from '../cards/dom.js';
import { GROUND } from './set.js';
import { poseOf } from './stops.js';

const SIZE = { width: 66, height: 88 };
const HOME = { from: 610, to: 830 };
const SCARE = 140;
const AWAY = 7;
const FLIGHT = 2.2;

export const createGull = (layer, view, sound) => {
  const node = el('div', { class: 'ting kaj-maage' }, symbolUse('folk', 'maage-sid'));
  layer.append(node);
  view.put(node, { x: 0, y: GROUND - SIZE.height, ...SIZE });
  const gull = { x: 720, up: 0, way: 1, mode: 'gaa', clock: 0 };

  const paint = () => {
    const s = view.scale;
    node.style.transform = `translate(${(gull.x - SIZE.width / 2) * s}px, ${-gull.up * s}px) scaleX(${gull.way})`;
  };

  return {
    paint,
    update(dt, hero, still) {
      gull.clock += dt;
      if (gull.mode === 'gaa') {
        const walking = gull.clock % 5 < 2.6;
        if (walking && !still) {
          gull.x += gull.way * 26 * dt;
          if (gull.x > HOME.to) gull.way = -1;
          if (gull.x < HOME.from) gull.way = 1;
        }
        node.classList.toggle('gaar', walking && !still);
        if (!still && Math.abs(hero - gull.x) < SCARE) {
          gull.mode = 'flyv';
          gull.clock = 0;
          gull.way = hero < gull.x ? 1 : -1;
          node.classList.remove('gaar');
          sound('maage');
        }
      } else if (gull.mode === 'flyv') {
        gull.x += gull.way * 260 * dt;
        gull.up += 210 * dt;
        poseOf(node, 'folk', Math.floor(gull.clock / 0.14) % 2 ? 'maage-flyv-2' : 'maage-flyv-1');
        if (gull.clock > FLIGHT) {
          gull.mode = 'vaek';
          gull.clock = 0;
          node.hidden = true;
        }
      } else if (gull.clock > AWAY) {
        const x = (HOME.from + HOME.to) / 2;
        if (Math.abs(hero - x) > SCARE * 2) {
          Object.assign(gull, { x, up: 0, mode: 'gaa', clock: 0 });
          poseOf(node, 'folk', 'maage-sid');
          node.hidden = false;
        }
      }
      paint();
    },
    show(on) {
      node.hidden = !on || gull.mode === 'vaek';
    },
  };
};

export const createSmoke = (layer, view) => {
  const node = el(
    'div',
    { class: 'kaj-roeg', hidden: true },
    symbolUse('kaj', 'skib-roeg'),
    symbolUse('kaj', 'skib-roeg'),
  );
  layer.append(node);
  view.put(node, { x: 385, y: 292, width: 96, height: 126 });
  return on => (node.hidden = !on);
};
