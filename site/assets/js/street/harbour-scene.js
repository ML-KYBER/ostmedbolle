import { make, makeSvg, makeSymbol } from '../core/elements.js';
import { storage } from '../core/storage.js';

const SPRITE = 'assets/kvarter.svg?v=3';
const LAMPS = [
  [534, 772],
  [628, 772],
  [722, 772],
  [796, 760],
  [858, 760],
];

const ownsLamps = () => Boolean(storage.read('bmo-hav')?.owned?.includes('lygter'));

const lamps = () => {
  const group = makeSvg('g', { class: 'havn-lamper' });
  for (const [x, y] of LAMPS)
    group.append(
      makeSvg('path', { d: `M${x},${y}v-34`, class: 'havn-pael' }),
      makeSvg('circle', { cx: x, cy: y - 40, r: 22, class: 'havn-skaer' }),
      makeSvg('circle', { cx: x, cy: y - 40, r: 8, class: 'havn-pare' }),
    );
  return group;
};

const picture = (viewBox, name) => makeSymbol(`${SPRITE}#${name}`, { viewBox });

const lighthouse = () => {
  const sweep = make('div', 'havn-fyr');
  const beam = makeSvg('svg', { viewBox: '-440 -440 880 880' });
  beam.append(
    makeSvg('use', { href: `${SPRITE}#havn-lys`, x: -440, y: -440, width: 880, height: 880 }),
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
    const quay = makeSvg('svg', { viewBox: '0 0 1280 860', class: 'havn-kaj' });
    quay.append(lamps());
    body.append(quay);
  };

  return { layer, hangLamps };
}
