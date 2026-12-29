import { addStylesheet, make, makeSvg, makeSymbol } from '../../core/elements.js';
import { DEPTHS } from '../../street/view.js';
import { townSymbol } from '../figures.js';
import {
  AFLOAT,
  BEHIND_HIM,
  COUNTER,
  DEEP,
  EDGE,
  GULL,
  IN_FRONT_OF_HIM,
  MOSAIC,
  NEAREST,
  ON_THE_PLANKS,
  PLANKS,
  SHEETS,
  SIGN,
  WALL,
  WAVES,
} from './set.js';

const STYLE = '/assets/css/town/arrival.css';
const HOUSE = 389;
const WAVE = 400;
const PLANK = 1480;
const STONES = 1200;

const put = (node, [x, y, width]) => {
  for (const [name, value] of Object.entries({ '--x': x, '--y': y, '--b': width }))
    node.style.setProperty(name, String(value));
  return node;
};

const thing = ([sheet, id, place, name = '']) =>
  put(
    makeSymbol(`${SHEETS[sheet]}#${id}`, {
      viewBox: `0 0 ${place[2]} ${place[3]}`,
      class: `velk-ting ${name}`.trim(),
    }),
    place,
  );

const px = value => `${value.toFixed(1)}px`;

const upTo = (width, length) => Array.from({ length: Math.ceil(width / length) }, (_, i) => i);

const waves = (id, down, width) => {
  const drift = make('div', 'velk-boelger');
  const pieces = upTo(width + WAVE, WAVE);
  const wide = pieces.length * WAVE;
  const row = makeSvg('svg', { viewBox: `0 0 ${wide} 120` });
  for (const i of pieces) {
    const place = { x: i * WAVE, width: WAVE + 2, height: 120 };
    row.append(makeSvg('use', { href: `${SHEETS.quay}#${id}`, ...place }));
  }
  drift.append(row);
  return put(drift, [0, -down, wide]);
};

const water = (name, west, ...rows) => {
  const node = put(make('div', `velk-vand ${name}`), [west, 0, EDGE - west]);
  node.append(...rows);
  return node;
};

const drawQuay = west => {
  const width = EDGE - west;
  const [behind, ...before] = WAVES;
  const depth = put(make('i', 'velk-dybt'), [0, -DEEP, width]);
  const planks = upTo(width, PLANK).map(i =>
    thing([PLANKS[0], PLANKS[1], [EDGE - (i + 1) * PLANK - 1.5, ...PLANKS[2].slice(1)]]),
  );
  return [
    water('bag', west),
    ...AFLOAT.map(thing),
    water('', west, waves('boelge-2', behind, width)),
    ...planks,
    ...ON_THE_PLANKS.map(thing),
    water('', west, depth, ...before.map(down => waves('boelge-1', down, width))),
    thing(WALL),
  ];
};

/** Below what the town shows of its ground, all the way over to its last house on the screen. */
const pave = section => {
  const stones = make('div', 'velk-fliser');
  for (const i of upTo(section.clientWidth * 2.5, STONES))
    stones.append(thing(['arrival', 'fliser', [i * STONES, 0, STONES, 640]]));
  return stones;
};

const hidden = (name, things) => {
  const node = make('div', name);
  node.setAttribute('aria-hidden', 'true');
  node.append(...things);
  return node;
};

const layer = (name, things) => hidden(`velk-lag ${name}`, things);

const gull = () =>
  hidden(
    'velk-maage',
    GULL.map(id => makeSymbol(`${SHEETS.arrival}#${id}`, { viewBox: '0 0 120 160' })),
  );

/** What the street cuts off at its left edge, the castle on a tablet and the signpost on a phone. */
const beyondTheEdge = section => {
  const castle = section.querySelector('.borg');
  const [row, house] = [castle.parentElement, castle].map(node => node.cloneNode(false));
  house.append(castle.querySelector('.lag').cloneNode(true));
  row.append(house);
  const rest = make('div');
  rest.append(row, section.querySelector('.gade-pynt .gadeskilt').cloneNode(true));
  return hidden('velk-kant', [rest]);
};

const load = async sheet => {
  const answer = await fetch(sheet);
  if (!answer.ok) throw new Error(`sheet ${sheet}`);
  await answer.blob();
};

/** The quay and the gate, which only stand there the first time somebody comes to the town. */
export const buildStage = async (section, { house, west }) => {
  await Promise.all([
    addStylesheet(STYLE),
    document.fonts.ready,
    ...Object.values(SHEETS).map(load),
  ]);
  const counter = put(
    townSymbol('taeller', { viewBox: '0 0 120 160', class: 'velk-ting velk-taeller' }),
    COUNTER,
  );
  const coast = thing(['quay', 'fjernt', [0, 0, 1600, 180], 'velk-fjern']);
  const sea = thing(['arrival', 'aabent-hav', [0, 0, 1280, 194], 'velk-hav']);
  const from = Math.floor((west / house) * HOUSE);
  const quay = layer('velk-kaj', [
    ...drawQuay(from),
    pave(section),
    ...[MOSAIC, ...BEHIND_HIM].map(thing),
  ]);
  const sign = thing(SIGN);
  const gate = layer('velk-port', [...IN_FRONT_OF_HIM.map(thing), sign, counter]);
  const nearest = layer('velk-naer', NEAREST.map(thing));

  const bird = gull();
  const edge = beyondTheEdge(section);

  section.querySelector('.gade-skyline').after(coast, bird);
  section.querySelector('.havn-krop')?.append(sea);
  section.append(edge, quay, gate, nearest);
  return {
    counter,
    begin: () => bird.classList.add('flyver'),
    fit({ gap, away }, lowered) {
      for (const node of [quay, gate, nearest]) node.style.setProperty('--luft', px(gap));
      nearest.style.setProperty('--foran', px(-away * (DEPTHS.front - 1)));
      sign.style.setProperty('--ned', px(lowered));
      edge.style.setProperty('--rullet', px(section.querySelector('.gade-strip').scrollLeft));
      edge.style.setProperty('--bredde', px(section.clientWidth));
    },
    open: () => quay.classList.add('aaben'),
    strike: () => [coast, bird, sea, edge, quay, gate, nearest].forEach(node => node.remove()),
  };
};
