import { BUN_COLORS, CHEESE_COLORS, quiz } from './quiz-data.js';
import { createSvgElement, reducedMotion } from '../core/helpers.js';

const BUN_BASE_PATH = 'M64 146C66 174 102 180 150 180C198 180 234 174 236 146Z';
const BUTTER_HEIGHTS = { tyk: 12, tynd: 5, ingen: 0 };
const CHEESE_DOTS = {
  mild: [
    [90, 4, 2.6],
    [128, 5, 2.2],
    [176, 4, 2.8],
    [214, 5, 2],
  ],
  knas: [
    [78, 3, 1.6],
    [96, 6, 1.3],
    [121, 4, 1.7],
    [139, 6, 1.2],
    [163, 3, 1.5],
    [188, 6, 1.6],
    [207, 4, 1.3],
    [226, 5, 1.5],
  ],
};
const CRYSTAL_DOTS = [
  [92, 4, 1.6],
  [134, 5, 1.4],
  [181, 3, 1.6],
  [216, 5, 1.3],
];
const SLICE_HEIGHT = 8;
const SLICE_SHIFTS = [0, 7, -6];
const PRICE_TAGS = { 30: '< 30 kr.', 40: '< 40 kr.', alt: '∞ kr.' };
const PLACE_FLAGS = { her: 'Her!', kbh: 'KBH', aarhus: 'Aarhus', dk: 'DK' };
const GROUP_FOR_ANSWER = {
  ost: 'top',
  kit: 'top',
  pris: 'pris',
  hvor: 'hvor',
  bolle: 'bolle',
  smor: 'smor',
};
const DROP_KEYFRAMES = [
  { transform: 'translateY(-110px)', opacity: 0 },
  { transform: 'translateY(5px) scaleY(.9)', opacity: 1, offset: 0.72 },
  { transform: 'none', opacity: 1 },
];
const DROP_TIMING = { duration: 560, easing: 'cubic-bezier(.3,.8,.4,1)' };

const outlined = attributes => ({ class: 's', ...attributes });

const path = attributes => createSvgElement('path', attributes);

const layer = (key, ...children) => {
  const group = createSvgElement('g', { 'data-k': key });
  group.append(...children);
  return group;
};

const label = (x, y, className, text) => {
  const element = createSvgElement('text', { x, y, class: className, 'text-anchor': 'middle' });
  element.textContent = text;
  return element;
};

const shadowLayer = () =>
  layer(
    'skygge',
    createSvgElement('ellipse', { cx: 150, cy: 184, rx: 100, ry: 8, class: 'q-skygge' }),
  );

const baseLayer = answer =>
  answer
    ? layer('bolle', path(outlined({ d: BUN_BASE_PATH, fill: BUN_COLORS[answer] })))
    : layer(
        'tom',
        path({ d: BUN_BASE_PATH, class: 'q-tom' }),
        path({ d: 'M60 120C60 58 240 58 240 120', class: 'q-tom' }),
      );

const butterLayer = y =>
  layer(
    'smor',
    path(
      outlined({
        d: `M62 146L62 ${y}Q76 ${y - 5} 90 ${y}T118 ${y}T146 ${y}T174 ${y}T202 ${y}T238 ${y}L238 146Z`,
        fill: '#FFE7A0',
      }),
    ),
  );

const cheeseLayer = (answer, bottom, top) => {
  const cheese = layer('ost');
  for (let y = top; y <= bottom; y += SLICE_HEIGHT) {
    const dx = SLICE_SHIFTS[(bottom - y) / SLICE_HEIGHT];
    cheese.append(
      path(
        outlined({
          d: `M${58 + dx} ${y}L${242 + dx} ${y}L${256 + dx} ${y + 20}L${232 + dx} ${y + 9}L${70 + dx} ${y + 9}L${46 + dx} ${y + 22}Z`,
          fill: CHEESE_COLORS[answer],
        }),
      ),
    );
  }
  for (const [cx, dy, r] of CHEESE_DOTS[answer] ?? CRYSTAL_DOTS)
    cheese.append(
      createSvgElement('circle', {
        cx,
        cy: top + dy,
        r,
        class: answer === 'mild' ? 'q-hul' : 'q-krystal',
      }),
    );
  return cheese;
};

const createSeed = (i, answer, bunBase) => {
  const x = 84 + i * 11 + (i % 2) * 3;
  const y = bunBase - 46 * (1 - ((x - 150) / 90) ** 2) + 7 + (i % 3) * 4;
  if (answer === 'perfekt')
    return createSvgElement('circle', { cx: x, cy: y, r: 1.5, class: 'q-birkes' });
  return createSvgElement('ellipse', {
    cx: x,
    cy: y,
    rx: 2.8,
    ry: 1.4,
    transform: `rotate(${((i * 37) % 70) - 35} ${x} ${y})`,
    class: 'q-sesam',
  });
};

const topLayer = (answer, bunBase) => {
  const top = layer(
    'top',
    path(
      outlined({
        d: `M60 ${bunBase}C60 ${bunBase - 62} 240 ${bunBase - 62} 240 ${bunBase}Z`,
        fill: BUN_COLORS[answer],
      }),
    ),
    path({ d: `M92 ${bunBase - 26}Q110 ${bunBase - 40} 136 ${bunBase - 43}`, class: 'q-glans' }),
  );
  if (answer !== 'ligeglad')
    for (let i = 0; i < 13; i++) top.append(createSeed(i, answer, bunBase));
  return top;
};

const cupLayer = () =>
  layer(
    'kop',
    path(outlined({ d: 'M8 150h32v24a8 8 0 0 1-8 8H16a8 8 0 0 1-8-8z', fill: 'var(--paper)' })),
    path(outlined({ d: 'M40 156a8 8 0 0 1 0 16', fill: 'none' })),
    path({ d: 'M18 142q-4-5 0-10t0-10M30 142q-4-5 0-10t0-10', class: 'q-damp' }),
  );

const sweetLayer = () =>
  layer(
    'sodt',
    createSvgElement('circle', outlined({ cx: 276, cy: 166, r: 17, fill: '#C98A4B' })),
    path({
      d: 'M276 166m-3 0a3 3 0 1 1 6 0a6 6 0 1 1-12 0a9 9 0 1 1 18 0a12 12 0 1 1-24 0',
      class: 'q-spiral',
    }),
  );

const priceLayer = (answer, bunBase) =>
  layer(
    'pris',
    path({ d: `M247 47Q232 ${bunBase - 40} 214 ${bunBase - 24}`, class: 'q-snor' }),
    path(
      outlined({
        d: 'M250 34h40a4 4 0 0 1 4 4v18a4 4 0 0 1-4 4h-40l-10-13z',
        fill: 'var(--paper)',
      }),
    ),
    createSvgElement('circle', { cx: 248, cy: 47, r: 2.4, class: 'q-oje' }),
    label(271, 52, 'q-skrift', PRICE_TAGS[answer]),
  );

const flagLayer = (answer, bunBase) =>
  layer(
    'hvor',
    path({ d: `M150 ${bunBase - 40}V8`, class: 'q-pind' }),
    path(outlined({ d: 'M150 9h48l-8 10 8 10h-48z', fill: '#FF632C' })),
    label(172, 25, 'q-skrift lys', PLACE_FLAGS[answer]),
  );

const layersFor = ({ bolle, smor, ost, kit, pris, hvor }) => {
  const layers = [shadowLayer(), baseLayer(bolle)];
  const butterHeight = BUTTER_HEIGHTS[smor] ?? 0;
  let stackTop = 146 - butterHeight;
  if (butterHeight) layers.push(butterLayer(stackTop));
  if (ost) {
    const bottom = stackTop - 9;
    stackTop = bottom - (ost === 'meget' ? 2 : 0) * SLICE_HEIGHT;
    layers.push(cheeseLayer(ost, bottom, stackTop));
  }
  if (!kit) return layers;
  const bunBase = stackTop - 1;
  layers.push(topLayer(bolle, bunBase));
  if (kit !== 'nej') layers.push(cupLayer());
  if (kit === 'kit') layers.push(sweetLayer());
  if (pris) layers.push(priceLayer(pris, bunBase));
  if (hvor) layers.push(flagLayer(hvor, bunBase));
  return layers;
};

const animateLayer = (key, keyframes, timing) =>
  quiz.scene.querySelector(`[data-k="${key}"]`)?.animate(keyframes, timing);

export const drawQuizBun = changedKey => {
  quiz.scene.replaceChildren(...layersFor(quiz.answers));
  if (!changedKey || reducedMotion.matches) return;
  animateLayer(GROUP_FOR_ANSWER[changedKey], DROP_KEYFRAMES, DROP_TIMING);
  if (changedKey === 'ost') animateLayer('ost', DROP_KEYFRAMES, DROP_TIMING);
  if (changedKey !== 'kit') return;
  animateLayer(
    'kop',
    [
      { transform: 'translateX(-70px)', opacity: 0 },
      { transform: 'none', opacity: 1 },
    ],
    { duration: 520, delay: 220, easing: 'cubic-bezier(.2,1.3,.4,1)', fill: 'backwards' },
  );
  animateLayer(
    'sodt',
    [
      { transform: 'translateX(70px) rotate(90deg)', opacity: 0 },
      { transform: 'none', opacity: 1 },
    ],
    { duration: 560, delay: 340, easing: 'cubic-bezier(.2,1.3,.4,1)', fill: 'backwards' },
  );
};
