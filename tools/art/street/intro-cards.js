import { bun } from './bun.js';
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
import { SIGN_ART, signBadge } from './intro-signs.js';
import {
  bagMotif,
  bydelMotif,
  confetti,
  flourPuff,
  introPennant,
  podiumParticle,
  rollingPin,
} from './intro-town.js';
import { CHEESE, CREAM, LEAF, PINK, SKY } from './paint.js';
import { curve, dot, line, plate, seeded, sparkle, wobble } from './shapes.js';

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
];
