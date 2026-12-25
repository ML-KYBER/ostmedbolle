import { seededRandom } from '../../assets/js/core/random.js';
import {
  BOARD_COLOUR,
  BUTTER_COLOUR,
  CHEESE_COLOURS,
  HONEY_COLOUR,
  JAM_COLOUR,
  MELTED_COLOUR,
  PEPPER_COLOUR,
  SALT_COLOUR,
  crumbColour,
  hex,
  shade,
  skinColour,
} from './colours.js';
import { BUTTER_HEIGHT, MM, bunHalfHeight, bunRadius } from './shape.js';

const NS = 'http://www.w3.org/2000/svg';
const INK = '#2b1d14';
const UNIT = 80;
const FLOOR = 220;
const CENTRE = 150;
const SLICE = 116;
const GRAINS = 22;
const HONEY_POINTS = [-1, -0.6, -0.2, 0.2, 0.6, 1];

const svg = (tag, attributes = {}, parent) => {
  const node = document.createElementNS(NS, tag);
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
  parent?.append(node);
  return node;
};

const set = (node, attributes) => {
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, String(value));
};

const visibility = isShown => (isShown ? 'visible' : 'hidden');

const drawGrains = (parent, { top, width }, fill, stroke) => {
  const spread = width * 0.85;
  const random = seededRandom(5);
  const grains = Array.from({ length: GRAINS }, () => ({
    cx: CENTRE + (random() - 0.5) * spread,
    cy: top - random() * 5,
    r: 1.6 + random() * 1.2,
  }));
  for (const grain of grains)
    svg('circle', { ...grain, fill: hex(fill), stroke, 'stroke-width': 0.6 }, parent);
};

const drawHoney = (parent, { top, width }) => {
  const reach = width * 0.4;
  const wave = HONEY_POINTS.map((at, i) => `${CENTRE + at * reach} ${top - (i % 2 ? 7 : 2)}`);
  svg(
    'path',
    {
      d: `M ${wave.join(' L ')}`,
      fill: 'none',
      stroke: hex(HONEY_COLOUR),
      'stroke-width': 4.5,
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
    },
    parent,
  );
};

const drawJam = (parent, { top, width }) => {
  svg(
    'ellipse',
    {
      cx: CENTRE,
      cy: top - 3,
      rx: width * 0.38,
      ry: 6,
      fill: hex(JAM_COLOUR),
      stroke: INK,
      'stroke-width': 2,
    },
    parent,
  );
  const berry = { cx: CENTRE + 12, cy: top - 9, r: 5, fill: hex(shade(JAM_COLOUR, 1.4)) };
  svg('circle', berry, parent);
};

const TOPPINGS = {
  peber: (parent, slice) => drawGrains(parent, slice, PEPPER_COLOUR, 'none'),
  salt: (parent, slice) => drawGrains(parent, slice, SALT_COLOUR, INK),
  honning: drawHoney,
  syltetoej: drawJam,
};

const buildBoard = root => {
  svg('ellipse', { cx: CENTRE, cy: FLOOR + 8, rx: 120, ry: 12, fill: 'rgba(43,29,20,0.25)' }, root);
  svg(
    'rect',
    {
      x: 25,
      y: FLOOR,
      width: 250,
      height: 26,
      rx: 13,
      fill: hex(BOARD_COLOUR),
      stroke: INK,
      'stroke-width': 2.5,
    },
    root,
  );
};

const buildParts = root => {
  const crust = { stroke: INK, 'stroke-width': 2.5, 'stroke-linejoin': 'round' };
  buildBoard(root);
  const body = svg('path', crust, root);
  const strip = svg('rect', { stroke: INK, 'stroke-width': 2 }, root);
  const butter = svg('rect', { stroke: INK, 'stroke-width': 2, rx: 2 }, root);
  const cheese = svg('rect', { stroke: INK, 'stroke-width': 2.5, rx: 4 }, root);
  const toppings = svg('g', {}, root);
  const lid = svg('g', {}, root);
  const lidShape = svg('path', crust, lid);
  return { body, strip, butter, cheese, toppings, lid, lidShape };
};

const drawCrust = (parts, bun, { radius, height, isWhole }) => {
  const skin = hex(skinColour(bun.amount, bun.doughId));
  const middle = FLOOR - height;
  const left = `${CENTRE - radius} ${middle}`;
  const right = `${CENTRE + radius} ${middle}`;
  set(parts.body, {
    d: isWhole
      ? `M ${left} A ${radius} ${height} 0 1 1 ${right} A ${radius} ${height} 0 1 1 ${left} Z`
      : `M ${left} A ${radius} ${height} 0 0 0 ${right} Z`,
    fill: skin,
  });
  set(parts.strip, {
    x: CENTRE - radius,
    y: middle - 5,
    width: radius * 2,
    height: 5,
    fill: hex(crumbColour(bun.doughId, bun.cutId === 'ristet', bun.amount)),
    visibility: visibility(!isWhole),
  });
  set(parts.lid, {
    transform: `translate(222 ${FLOOR - height * 2 - 60}) rotate(34)`,
    visibility: visibility(!isWhole),
  });
  set(parts.lidShape, {
    d: `M ${-radius} 0 A ${radius} ${height} 0 0 1 ${radius} 0 Z`,
    fill: skin,
  });
};

const drawFilling = (parts, bun, { height, isWhole }) => {
  const spread = isWhole ? 0.5 : 1;
  const base = isWhole ? FLOOR - height * 2 + 3 : FLOOR - height - 5;
  const isMelted = bun.butterId === 'smeltet';
  const butterHeight = BUTTER_HEIGHT[bun.butterId] * UNIT * 1.5;
  const butterWidth = SLICE * (isMelted ? 0.9 : 0.8) * spread;
  set(parts.butter, {
    x: CENTRE - butterWidth / 2,
    y: base - butterHeight,
    width: butterWidth,
    height: butterHeight,
    fill: hex(isMelted ? MELTED_COLOUR : BUTTER_COLOUR),
    visibility: visibility(butterHeight > 0),
  });
  const cheeseHeight = bun.thickness * MM * UNIT * 1.5;
  const width = SLICE * spread;
  const top = base - butterHeight - cheeseHeight;
  set(parts.cheese, {
    x: CENTRE - width / 2,
    y: top,
    width,
    height: cheeseHeight,
    fill: hex(CHEESE_COLOURS[bun.cheeseId]),
  });
  return { top, width };
};

export const createSvgBun = host => {
  const root = svg('svg', {
    viewBox: '0 0 300 300',
    role: 'img',
    'aria-label': 'Bollen tegnet som billede',
    class: 'bolle-svg',
  });
  const parts = buildParts(root);
  host.append(root);

  return {
    root,
    update: bun => {
      const form = {
        height: bunHalfHeight(bun.proof, bun.doughId, bun.amount) * UNIT * 1.5,
        radius: bunRadius(bun.proof) * UNIT,
        isWhole: bun.cutId === 'hel',
      };
      drawCrust(parts, bun, form);
      const slice = drawFilling(parts, bun, form);
      parts.toppings.replaceChildren();
      TOPPINGS[bun.toppingId]?.(parts.toppings, slice);
    },
  };
};
