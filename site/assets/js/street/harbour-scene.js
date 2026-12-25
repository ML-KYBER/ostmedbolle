import { storage } from '../core/utils.js';

const SVG = 'http://www.w3.org/2000/svg';
const SPRITE = 'assets/kvarter.svg?v=3';
const LAMPS = [
  [534, 772],
  [628, 772],
  [722, 772],
  [796, 760],
  [858, 760],
];

const make = (tag, className) => {
  const el = document.createElement(tag);
  el.className = className;
  return el;
};

const draw = (tag, attributes = {}) => {
  const el = document.createElementNS(SVG, tag);
  for (const [name, value] of Object.entries(attributes)) el.setAttribute(name, value);
  return el;
};

const ownsLamps = () => {
  try {
    return JSON.parse(storage.get('bmo-hav')).owned.includes('lygter');
  } catch (error) {
    return false;
  }
};

const lamps = () => {
  const group = draw('g', { class: 'havn-lamper' });
  for (const [x, y] of LAMPS)
    group.append(
      draw('path', { d: `M${x},${y}v-34`, class: 'havn-pael' }),
      draw('circle', { cx: x, cy: y - 40, r: 22, class: 'havn-skaer' }),
      draw('circle', { cx: x, cy: y - 40, r: 8, class: 'havn-pare' }),
    );
  return group;
};

const picture = (viewBox, name) => {
  const svg = draw('svg', { viewBox });
  svg.append(draw('use', { href: `${SPRITE}#${name}` }));
  return svg;
};

const lighthouse = () => {
  const sweep = make('div', 'havn-fyr');
  const beam = draw('svg', { viewBox: '-440 -440 880 880' });
  beam.append(
    draw('use', { href: `${SPRITE}#havn-lys`, x: -440, y: -440, width: 880, height: 880 }),
  );
  sweep.append(beam);
  return sweep;
};

export function createHarbourScene() {
  const layer = make('div', 'gade-havn');
  layer.setAttribute('aria-hidden', 'true');
  const body = make('div', 'havn-krop');
  const boat = make('div', 'havn-baad');
  boat.append(picture('0 0 290 290', 'havn-baad'));
  body.append(make('i', 'havn-glod'), picture('0 0 1280 860', 'havn'), boat);
  layer.append(lighthouse(), body);

  const hangLamps = () => {
    body.querySelector('.havn-kaj')?.remove();
    if (!ownsLamps()) return;
    const quay = draw('svg', { viewBox: '0 0 1280 860', class: 'havn-kaj' });
    quay.append(lamps());
    body.append(quay);
  };

  return { layer, hangLamps };
}
