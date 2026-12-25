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

export const drawQuizBun = changedKey => {
  const answers = quiz.answers,
    groups = [];
  const addGroup = (key, ...children) => {
    const group = createSvgElement('g', { 'data-k': key });
    group.append(...children);
    groups.push(group);
    return group;
  };

  addGroup(
    'skygge',
    createSvgElement('ellipse', { cx: 150, cy: 184, rx: 100, ry: 8, class: 'q-skygge' }),
  );
  if (!answers.bolle)
    addGroup(
      'tom',
      path({ d: BUN_BASE_PATH, class: 'q-tom' }),
      path({ d: 'M60 120C60 58 240 58 240 120', class: 'q-tom' }),
    );
  else addGroup('bolle', path(outlined({ d: BUN_BASE_PATH, fill: BUN_COLORS[answers.bolle] })));

  const butterHeight = BUTTER_HEIGHTS[answers.smor] ?? 0,
    butterTop = 146 - butterHeight;
  if (answers.smor && butterHeight)
    addGroup(
      'smor',
      path(
        outlined({
          d: `M62 146L62 ${butterTop}Q76 ${butterTop - 5} 90 ${butterTop}T118 ${butterTop}T146 ${butterTop}T174 ${butterTop}T202 ${butterTop}T238 ${butterTop}L238 146Z`,
          fill: '#FFE7A0',
        }),
      ),
    );

  let stackTop = butterTop;
  if (answers.ost) {
    const cheeseTop = butterTop - 9,
      slices = answers.ost === 'meget' ? 3 : 1,
      cheese = addGroup('ost');
    for (let i = slices - 1; i >= 0; i--) {
      const y = cheeseTop - i * 8,
        dx = [0, 7, -6][i];
      cheese.append(
        path(
          outlined({
            d: `M${58 + dx} ${y}L${242 + dx} ${y}L${256 + dx} ${y + 20}L${232 + dx} ${y + 9}L${70 + dx} ${y + 9}L${46 + dx} ${y + 22}Z`,
            fill: CHEESE_COLORS[answers.ost],
          }),
        ),
      );
    }
    for (const [x, dy, radius] of CHEESE_DOTS[answers.ost] ?? CRYSTAL_DOTS)
      cheese.append(
        createSvgElement('circle', {
          cx: x,
          cy: cheeseTop - (slices - 1) * 8 + dy,
          r: radius,
          class: answers.ost === 'mild' ? 'q-hul' : 'q-krystal',
        }),
      );
    stackTop = cheeseTop - (slices - 1) * 8;
  }

  if (answers.kit) {
    const bunBase = stackTop - 1,
      bunTop = addGroup(
        'top',
        path(
          outlined({
            d: `M60 ${bunBase}C60 ${bunBase - 62} 240 ${bunBase - 62} 240 ${bunBase}Z`,
            fill: BUN_COLORS[answers.bolle],
          }),
        ),
        path({
          d: `M92 ${bunBase - 26}Q110 ${bunBase - 40} 136 ${bunBase - 43}`,
          class: 'q-glans',
        }),
      );
    if (answers.bolle !== 'ligeglad') {
      for (let i = 0; i < 13; i++) {
        const x = 84 + i * 11 + (i % 2) * 3,
          y = bunBase - 46 * (1 - ((x - 150) / 90) ** 2) + 7 + (i % 3) * 4;
        bunTop.append(
          answers.bolle === 'perfekt'
            ? createSvgElement('circle', { cx: x, cy: y, r: 1.5, class: 'q-birkes' })
            : createSvgElement('ellipse', {
                cx: x,
                cy: y,
                rx: 2.8,
                ry: 1.4,
                transform: `rotate(${((i * 37) % 70) - 35} ${x} ${y})`,
                class: 'q-sesam',
              }),
        );
      }
    }
    if (answers.kit !== 'nej')
      addGroup(
        'kop',
        path(outlined({ d: 'M8 150h32v24a8 8 0 0 1-8 8H16a8 8 0 0 1-8-8z', fill: 'var(--paper)' })),
        path(outlined({ d: 'M40 156a8 8 0 0 1 0 16', fill: 'none' })),
        path({ d: 'M18 142q-4-5 0-10t0-10M30 142q-4-5 0-10t0-10', class: 'q-damp' }),
      );
    if (answers.kit === 'kit')
      addGroup(
        'sodt',
        createSvgElement('circle', outlined({ cx: 276, cy: 166, r: 17, fill: '#C98A4B' })),
        path({
          d: 'M276 166m-3 0a3 3 0 1 1 6 0a6 6 0 1 1-12 0a9 9 0 1 1 18 0a12 12 0 1 1-24 0',
          class: 'q-spiral',
        }),
      );
    if (answers.pris) {
      const priceTag = createSvgElement('text', {
        x: 271,
        y: 52,
        class: 'q-skrift',
        'text-anchor': 'middle',
      });
      priceTag.textContent = PRICE_TAGS[answers.pris];
      addGroup(
        'pris',
        path({ d: `M247 47Q232 ${bunBase - 40} 214 ${bunBase - 24}`, class: 'q-snor' }),
        path(
          outlined({
            d: 'M250 34h40a4 4 0 0 1 4 4v18a4 4 0 0 1-4 4h-40l-10-13z',
            fill: 'var(--paper)',
          }),
        ),
        createSvgElement('circle', { cx: 248, cy: 47, r: 2.4, class: 'q-oje' }),
        priceTag,
      );
    }
    if (answers.hvor) {
      const flagText = createSvgElement('text', {
        x: 172,
        y: 25,
        class: 'q-skrift lys',
        'text-anchor': 'middle',
      });
      flagText.textContent = PLACE_FLAGS[answers.hvor];
      addGroup(
        'hvor',
        path({ d: `M150 ${bunBase - 40}V8`, class: 'q-pind' }),
        path(outlined({ d: 'M150 9h48l-8 10 8 10h-48z', fill: '#FF632C' })),
        flagText,
      );
    }
  }

  quiz.scene.replaceChildren(...groups);
  if (!changedKey || reducedMotion.matches) return;
  quiz.scene
    .querySelector(`[data-k="${GROUP_FOR_ANSWER[changedKey]}"]`)
    ?.animate(DROP_KEYFRAMES, DROP_TIMING);
  if (changedKey === 'ost')
    quiz.scene.querySelector('[data-k="ost"]')?.animate(DROP_KEYFRAMES, DROP_TIMING);
  if (changedKey === 'kit') {
    quiz.scene.querySelector('[data-k="kop"]')?.animate(
      [
        { transform: 'translateX(-70px)', opacity: 0 },
        { transform: 'none', opacity: 1 },
      ],
      { duration: 520, delay: 220, easing: 'cubic-bezier(.2,1.3,.4,1)', fill: 'backwards' },
    );
    quiz.scene.querySelector('[data-k="sodt"]')?.animate(
      [
        { transform: 'translateX(70px) rotate(90deg)', opacity: 0 },
        { transform: 'none', opacity: 1 },
      ],
      { duration: 560, delay: 340, easing: 'cubic-bezier(.2,1.3,.4,1)', fill: 'backwards' },
    );
  }
};
