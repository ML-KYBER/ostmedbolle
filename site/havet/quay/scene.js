import { symbolUse } from '../game/art.js';
import { makeSvg } from '../../assets/js/core/elements.js';
import { el } from '../cards/dom.js';
import { HORIZON, SET, SPLASH, STRIPS, flagsFor, papersFor, setFor } from './set.js';

const LAYERS = ['himmel', 'fjern', 'vand', 'skib', 'bag', 'kaj', 'folk', 'baad', 'foran'];

const SPAN = { x: -2200, width: 7000 };
const BANDS = [
  ['b1', HORIZON, 32],
  ['b2', 564, 66],
  ['b3', 628, 420],
  ['dyb', 874, 900],
];

const FOAM = [
  [546, 0.55, 90],
  [556, 0.6, 310],
  [590, 0.8, 170],
  [606, 0.9, 40],
  [652, 1.05, 260],
  [690, 1.15, 110],
];

const foamRow = ([, size, offset]) => {
  const root = makeSvg('svg', {
    class: 'kaj-skum',
    viewBox: `0 0 ${SPAN.width} 20`,
    'aria-hidden': 'true',
  });
  let path = '';
  for (let x = offset; x < SPAN.width; x += 400)
    path += `M${x},12q${8 * size},${-8 * size} ${16 * size},0t${16 * size},0`;
  root.append(makeSvg('path', { d: path }));
  return root;
};

const crest = () => {
  const root = makeSvg('svg', { viewBox: '0 0 336 48', preserveAspectRatio: 'none' });
  const line = 'M6,14q18,-11 36,0t36,0 36,0 36,0 36,0 36,0 36,0 36,0 36,0';
  root.append(
    makeSvg('path', { class: 'vand', d: `${line}Q250,52 168,44T6,14Z` }),
    makeSvg('path', { class: 'skum', d: line }),
  );
  return root;
};

export const createScene = (world, view) => {
  const layers = Object.fromEntries(
    LAYERS.map(name => [name, el('div', { class: `lag lag-${name}`, 'aria-hidden': 'true' })]),
  );
  world.append(...Object.values(layers));

  for (const [name, y, height] of BANDS) {
    const band = el('div', { class: `kaj-hav ${name}` });
    layers.vand.append(band);
    view.put(band, { ...SPAN, y, height });
  }
  FOAM.forEach((row, i) => {
    const drift = el('div', { class: `kaj-drift d${(i % 3) + 1}` }, foamRow(row));
    layers.vand.append(drift);
    view.put(drift, { ...SPAN, y: row[0], height: 20 });
  });

  const beam = el('div', { class: 'kaj-straale' });
  layers.fjern.append(beam);
  view.put(beam, { x: 757, y: 340, width: 247, height: 91 });

  const depth = el('div', { class: 'kaj-hav for' });
  layers.foran.append(depth);
  view.put(depth, { ...SPAN, y: 990, height: 800 });

  const splash = el('div', { class: 'kaj-skvulp' }, crest());
  layers.foran.append(splash);
  view.put(splash, SPLASH);

  for (const strip of STRIPS) {
    const drift = el('div', { class: `kaj-drift ${strip.id}` });
    layers[strip.layer].append(drift);
    for (let x = SPAN.x; x < SPAN.x + SPAN.width; x += 400) {
      const piece = el('div', { class: 'kaj-strimmel' }, symbolUse('kaj', strip.id));
      drift.append(piece);
      view.put(piece, { x, y: strip.y, width: 402, height: 120.6 });
    }
    view.put(drift, { x: 0, y: 0 });
  }

  const things = new Map();
  let papers = [];

  const make = entry => {
    const name = `ting t-${entry.id}${entry.glows ? ' lyser' : ''}${entry.flip ? ' vendt' : ''}`;
    const node = el('div', { class: name }, symbolUse(entry.sheet, entry.id));
    const after = [...things.values()].filter(
      thing => thing.entry.layer === entry.layer && thing.order > entry.order,
    );
    const next = after.sort((a, b) => a.order - b.order)[0];
    layers[entry.layer].insertBefore(node, next?.node ?? null);
    return node;
  };

  const keyOf = entry => `${entry.id}:${entry.x}`;

  const refresh = state => {
    const flags = flagsFor(state);
    const wanted = setFor(flags).filter(entry => entry.id !== 'kaptajn');
    const keys = new Set(wanted.map(keyOf));
    for (const [key, thing] of things)
      if (!keys.has(key)) {
        view.drop(thing.placed);
        things.delete(key);
      }
    for (const entry of wanted) {
      const key = keyOf(entry);
      if (things.has(key)) continue;
      const order = SET.indexOf(entry);
      const node = make({ ...entry, order });
      const placed = view.put(node, entry);
      things.set(key, { entry, node, placed, order });
    }
    papers.forEach(view.drop);
    papers = papersFor(flags).map(paper => {
      const node = el('div', { class: 'kaj-seddel' });
      node.style.background = paper.fill;
      node.style.rotate = `${paper.turn}deg`;
      layers.bag.append(node);
      return view.put(node, paper);
    });
    return flags;
  };

  const nodesOf = id =>
    [...things.values()].filter(thing => thing.entry.id === id).map(thing => thing.node);

  return { layers, refresh, nodesOf };
};
