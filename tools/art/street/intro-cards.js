import { bun } from './bun.js';
import { poly } from './castle-kit.js';
import { boersenMotif, tickerChip, tickerTape } from './intro-exchange.js';
import { INTRO, introArrow } from './intro-kit.js';
import {
  galaksenMotif,
  galaksenRing,
  galaksenStreak,
  indeksLine,
  indeksMotif,
  indeksTag,
  kroneCoin,
  receipt,
  regnskabMotif,
  tenCoin,
} from './intro-motifs.js';
import { SIGN_ART, ovalShape, signBadge } from './intro-signs.js';
import {
  bagMotif,
  bydelMotif,
  confetti,
  flourPuff,
  introPennant,
  podiumParticle,
  rollingPin,
} from './intro-town.js';
import { CHEESE, CREAM, INK, LEAF, PAPER, PINK, SKY } from './paint.js';
import {
  box,
  curve,
  dot,
  line,
  num,
  oval,
  plate,
  ring,
  seeded,
  shape,
  soft,
  sparkle,
  wobble,
} from './shapes.js';

const arcBetween = (c, rad, from, to, through, steps) => {
  const angle = p => Math.atan2(p[1] - c[1], p[0] - c[0]);
  const turn = v => ((v % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
  const a = angle(from);
  const span = turn(angle(to) - a);
  const total = turn(through - a) < span ? span : span - 2 * Math.PI;
  return Array.from({ length: steps + 1 }, (_, i) => {
    const t = a + (total * i) / steps;
    return [c[0] + rad * Math.cos(t), c[1] + rad * Math.sin(t)];
  });
};

const crescent = (c1, big, c2, small) => {
  const d = Math.hypot(c2[0] - c1[0], c2[1] - c1[1]);
  const ux = (c2[0] - c1[0]) / d;
  const uy = (c2[1] - c1[1]) / d;
  const a = (big * big - small * small + d * d) / (2 * d);
  const h = Math.sqrt(big * big - a * a);
  const mx = c1[0] + a * ux;
  const my = c1[1] + a * uy;
  const p = [mx - h * uy, my + h * ux];
  const q = [mx + h * uy, my - h * ux];
  const away = Math.atan2(-uy, -ux);
  return [
    ...arcBetween(c1, big, p, q, away, 28),
    ...arcBetween(c2, small, q, p, away, 22).slice(1, -1),
  ];
};

const horoskopMotif = () => {
  const r = seeded(811);
  const moonShape = curve(wobble(crescent([112, 124], 84, [152, 110], 74), r, 1.2));
  return (
    plate(moonShape, CHEESE, r, 4) +
    line('M46,96Q40,130 54,164', 6, CREAM, { opacity: '.7' }) +
    line('M56,128Q64,136 72,128', 4) +
    dot(58, 146, 6, PINK, { opacity: '.8' }) +
    sparkle(178, 70, 17, CREAM, 2.8) +
    sparkle(196, 150, 11, CHEESE, 2.6) +
    sparkle(146, 196, 8, CREAM, 2.2) +
    sparkle(206, 30, 7, CHEESE, 2)
  );
};

const musicNote = () => {
  const r = seeded(821);
  return (
    line('M34,64L34,12', 9, CREAM) +
    soft('M34,12Q52,18 52,36Q48,28 34,26Z', CREAM, {
      stroke: CREAM,
      'stroke-width': 7,
      'stroke-linejoin': 'round',
    }) +
    line('M34,64L34,12', 4) +
    shape('M34,12Q52,18 52,36Q48,28 34,26Z', PINK, 2.6) +
    shape(ovalShape(23, 66, 13, 9.5, r, 0.6), PINK, 3, { transform: 'rotate(-20 23 66)' })
  );
};

const musicPair = () => {
  const r = seeded(827);
  return (
    line('M30,66L30,18M72,58L72,10', 9, CREAM) +
    soft(
      poly([
        [29, 14],
        [73, 6],
        [73, 18],
        [29, 26],
      ]),
      CREAM,
      { stroke: CREAM, 'stroke-width': 7, 'stroke-linejoin': 'round' },
    ) +
    line('M30,66L30,18M72,58L72,10', 4) +
    shape(
      poly([
        [29, 14],
        [73, 6],
        [73, 18],
        [29, 26],
      ]),
      INK,
      2,
    ) +
    shape(ovalShape(19, 68, 12, 9, r, 0.6), SKY, 3, { transform: 'rotate(-20 19 68)' }) +
    shape(ovalShape(61, 60, 12, 9, r, 0.6), SKY, 3, { transform: 'rotate(-20 61 60)' })
  );
};

const record = () =>
  ring(42, 42, 36, INTRO.vinyl, 3) +
  line(curve(oval(42, 42, 39, 39, 28)), 2.4, CREAM) +
  line(curve(oval(42, 42, 29, 29, 24)), 1.6, INTRO.groove) +
  line(curve(oval(42, 42, 22, 22, 20)), 1.6, INTRO.groove) +
  ring(42, 42, 12, CHEESE, 2.4) +
  dot(42, 42, 2.4, INK) +
  line('M16,30Q22,16 36,11', 3, CREAM, { opacity: '.45' });

const SUITS = {
  hjerter: [
    'M0,12C-16,0 -14,-12 -6,-12C-2,-12 0,-9 0,-7C0,-9 2,-12 6,-12C14,-12 16,0 0,12Z',
    INTRO.red,
  ],
  spar: [
    'M0,-12C-16,0 -14,10 -6,10C-2,10 0,7 0,5C0,7 2,10 6,10C14,10 16,0 0,-12ZM0,4L-5,14L5,14Z',
    INK,
  ],
};

const cardSuit = (kind, x, y, s, turn = 0) =>
  `<g transform="translate(${x} ${y}) rotate(${turn}) scale(${s})">${shape(SUITS[kind][0], SUITS[kind][1], num(2.4 / s))}</g>`;

const introCard = (kind, seed) => {
  const r = seeded(seed);
  return (
    plate(box(6, 6, 64, 92, r, 16, 1), CREAM, r) +
    cardSuit(kind, 35, 50, 1.5) +
    cardSuit(kind, 16, 18, 0.5) +
    cardSuit(kind, 54, 80, 0.5, 180)
  );
};

const chip = color =>
  ring(40, 40, 34, color, 3.2) +
  Array.from({ length: 6 }, (_, k) => {
    const a = (Math.PI * k) / 3;
    return line(
      `M${num(40 + 24 * Math.cos(a))},${num(40 + 24 * Math.sin(a))}L${num(40 + 32 * Math.cos(a))},${num(40 + 32 * Math.sin(a))}`,
      7,
      CREAM,
    );
  }).join('') +
  ring(40, 40, 18, color, 2.4) +
  line(curve(oval(40, 40, 13, 13, 18)), 1.8, CREAM, { 'stroke-dasharray': '4 4' }) +
  sparkle(40, 40, 7, CREAM, 1.6);

const envelope = () => {
  const r = seeded(853);
  return (
    plate(box(6, 8, 90, 62, r, 18, 1), PAPER, r) +
    line('M9,12L48,40L87,12', 2.6) +
    line('M9,60L36,32M87,60L60,32', 2, INK, { opacity: '.3' }) +
    ring(48, 40, 7, CHEESE, 2.2) +
    shape(box(70, 16, 84, 28, r, 8, 0.4), SKY, 1.8)
  );
};

export const INTROS = [
  ['boersen-pil-op', 100, 100, () => introArrow(true, INTRO.green, 601)],
  ['boersen-pil-ned', 100, 100, () => introArrow(false, INTRO.red, 607)],
  ['boersen-tal', 124, 64, tickerChip],
  ['boersen-tape', 480, 64, tickerTape],
  ['boersen-motiv', 240, 240, boersenMotif],
  ['galaksen-streg', 24, 240, galaksenStreak],
  ['galaksen-ring', 140, 80, galaksenRing],
  ['galaksen-stjerne', 60, 60, () => sparkle(30, 30, 24, CHEESE, 2.6)],
  ['galaksen-motiv', 240, 240, galaksenMotif],
  ['indeks-linje', 480, 200, indeksLine],
  ['indeks-bolle', 100, 90, () => bun(seeded(647), 50, 84, 84, 'grin')],
  ['indeks-tal', 110, 56, indeksTag],
  ['indeks-motiv', 240, 240, indeksMotif],
  ['regnskab-kvittering', 72, 112, receipt],
  ['regnskab-moent', 80, 80, kroneCoin],
  ['regnskab-tikrone', 80, 80, tenCoin],
  ['regnskab-motiv', 240, 240, regnskabMotif],
  ['bydel-vimpel-a', 64, 96, () => introPennant(SKY, 683)],
  ['bydel-vimpel-b', 64, 96, () => introPennant(PINK, 685)],
  ['bydel-vimpel-c', 64, 96, () => introPennant(LEAF, 687)],
  ['bydel-konfetti', 100, 100, confetti],
  ['bydel-podie', 100, 100, podiumParticle],
  ['bydel-motiv', 240, 240, bydelMotif],
  ['bag-mel', 100, 84, flourPuff],
  ['bag-bolle', 100, 90, () => bun(seeded(713), 50, 84, 84, 'smile')],
  ['bag-kagerulle', 170, 52, rollingPin],
  ['bag-motiv', 240, 240, bagMotif],
  ...Object.keys(SIGN_ART).map((id, i) => [
    `horoskop-tegn-${id}`,
    100,
    100,
    () => signBadge(id, i),
  ]),
  ['horoskop-stjerne', 40, 40, () => sparkle(20, 20, 15, CHEESE, 2.2)],
  ['horoskop-motiv', 240, 240, horoskopMotif],
  ['teket-node', 60, 84, musicNote],
  ['teket-noder', 90, 84, musicPair],
  ['teket-plade', 84, 84, record],
  ['kasino-kort-hjerter', 72, 100, () => introCard('hjerter', 839)],
  ['kasino-kort-spar', 72, 100, () => introCard('spar', 841)],
  ['kasino-jeton-roed', 80, 80, () => chip(INTRO.red)],
  ['kasino-jeton-blaa', 80, 80, () => chip(SKY)],
  ['kiosk-brev', 100, 72, envelope],
];
