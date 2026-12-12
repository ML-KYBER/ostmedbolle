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
} from './bun-colours.js';
import { BUTTER_HEIGHT, MM, bunHalfHeight, bunRadius, seededRandom } from './bun-shape.js';

const NS = 'http://www.w3.org/2000/svg';
const UNIT = 80;
const FLOOR = 220;
const CENTRE = 150;
const SLICE = 116;

const svg = (tag, attributes = {}, parent) => {
  const node = document.createElementNS(NS, tag);
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
  parent?.append(node);
  return node;
};

const set = (node, attributes) => {
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, String(value));
};

const toppingMarks = (toppingId, top, width) => {
  const random = seededRandom(5);
  const marks = [];
  if (toppingId === 'peber' || toppingId === 'salt') {
    for (let i = 0; i < 22; i++) {
      marks.push({
        x: CENTRE + (random() - 0.5) * width,
        y: top - random() * 5,
        size: 1.6 + random() * 1.2,
      });
    }
  }
  return marks;
};

export const createSvgBun = host => {
  const root = svg('svg', {
    viewBox: '0 0 300 300',
    role: 'img',
    'aria-label': 'Bollen tegnet som billede',
    class: 'bolle-svg',
  });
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
      stroke: '#2b1d14',
      'stroke-width': 2.5,
    },
    root,
  );
  const body = svg(
    'path',
    { stroke: '#2b1d14', 'stroke-width': 2.5, 'stroke-linejoin': 'round' },
    root,
  );
  const strip = svg('rect', { stroke: '#2b1d14', 'stroke-width': 2 }, root);
  const butter = svg('rect', { stroke: '#2b1d14', 'stroke-width': 2, rx: 2 }, root);
  const cheese = svg('rect', { stroke: '#2b1d14', 'stroke-width': 2.5, rx: 4 }, root);
  const toppings = svg('g', {}, root);
  const lid = svg('g', {}, root);
  const lidShape = svg(
    'path',
    { stroke: '#2b1d14', 'stroke-width': 2.5, 'stroke-linejoin': 'round' },
    lid,
  );
  host.append(root);

  return {
    root,
    update: p => {
      const height = bunHalfHeight(p.proof, p.doughId, p.amount) * UNIT * 1.5;
      const radius = bunRadius(p.proof) * UNIT;
      const whole = p.cutId === 'hel';
      const toasted = p.cutId === 'ristet';
      const skin = hex(skinColour(p.amount, p.doughId));
      const faceY = whole ? FLOOR - height * 2 : FLOOR - height;
      set(body, {
        d: whole
          ? `M ${CENTRE - radius} ${FLOOR - height} A ${radius} ${height} 0 1 1 ${CENTRE + radius} ${FLOOR - height} A ${radius} ${height} 0 1 1 ${CENTRE - radius} ${FLOOR - height} Z`
          : `M ${CENTRE - radius} ${FLOOR - height} A ${radius} ${height} 0 0 0 ${CENTRE + radius} ${FLOOR - height} Z`,
        fill: skin,
      });
      set(strip, {
        x: CENTRE - radius,
        y: FLOOR - height - 5,
        width: radius * 2,
        height: 5,
        fill: hex(crumbColour(p.doughId, toasted, p.amount)),
        visibility: whole ? 'hidden' : 'visible',
      });
      set(lid, {
        transform: `translate(222 ${FLOOR - height * 2 - 60}) rotate(34)`,
        visibility: whole ? 'hidden' : 'visible',
      });
      set(lidShape, {
        d: `M ${-radius} 0 A ${radius} ${height} 0 0 1 ${radius} 0 Z`,
        fill: skin,
      });
      const spread = whole ? 0.5 : 1;
      const butterHeight = BUTTER_HEIGHT[p.butterId] * UNIT * 1.5;
      const cheeseHeight = p.thickness * MM * UNIT * 1.5;
      const baseY = whole ? faceY + 3 : faceY - 5;
      const melted = p.butterId === 'smeltet';
      const butterWidth = (melted ? SLICE * 0.9 : SLICE * 0.8) * spread;
      set(butter, {
        x: CENTRE - butterWidth / 2,
        y: baseY - butterHeight,
        width: butterWidth,
        height: butterHeight,
        fill: hex(melted ? MELTED_COLOUR : BUTTER_COLOUR),
        visibility: butterHeight > 0 ? 'visible' : 'hidden',
      });
      const cheeseWidth = SLICE * spread;
      set(cheese, {
        x: CENTRE - cheeseWidth / 2,
        y: baseY - butterHeight - cheeseHeight,
        width: cheeseWidth,
        height: cheeseHeight,
        fill: hex(CHEESE_COLOURS[p.cheeseId]),
      });
      const top = baseY - butterHeight - cheeseHeight;
      toppings.replaceChildren();
      if (p.toppingId === 'peber' || p.toppingId === 'salt') {
        const colour = hex(p.toppingId === 'peber' ? PEPPER_COLOUR : SALT_COLOUR);
        for (const mark of toppingMarks(p.toppingId, top, cheeseWidth * 0.85)) {
          svg(
            'circle',
            {
              cx: mark.x,
              cy: mark.y,
              r: mark.size,
              fill: colour,
              stroke: p.toppingId === 'salt' ? '#2b1d14' : 'none',
              'stroke-width': 0.6,
            },
            toppings,
          );
        }
      }
      if (p.toppingId === 'honning' || p.toppingId === 'syltetoej') {
        const honey = p.toppingId === 'honning';
        if (honey) {
          const reach = cheeseWidth * 0.4;
          const wave = [-1, -0.6, -0.2, 0.2, 0.6, 1].map(
            (at, i) => `${CENTRE + at * reach} ${top - (i % 2 ? 7 : 2)}`,
          );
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
            toppings,
          );
        } else {
          svg(
            'ellipse',
            {
              cx: CENTRE,
              cy: top - 3,
              rx: cheeseWidth * 0.38,
              ry: 6,
              fill: hex(JAM_COLOUR),
              stroke: '#2b1d14',
              'stroke-width': 2,
            },
            toppings,
          );
        }
        if (!honey)
          svg(
            'circle',
            { cx: CENTRE + 12, cy: top - 9, r: 5, fill: hex(shade(JAM_COLOUR, 1.4)) },
            toppings,
          );
      }
    },
  };
};
