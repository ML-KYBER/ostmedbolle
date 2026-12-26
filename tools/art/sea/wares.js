import * as H from './hand.js';
import boatDrawings from './boat.js';
import sailDrawings from './sail.js';
import harbourDrawings from './harbour-life.js';
import quayDrawings from './quay-decor.js';

const { C, INK, num, shape, soft, line, dot, ring, oblong, rod } = H;

const VIEW = '0 0 120 100';
const parts = new Map(
  [...boatDrawings, ...sailDrawings, ...harbourDrawings, ...quayDrawings].map(([id, , draw]) => [
    id,
    draw,
  ]),
);

const bolder = (art, by) =>
  art.replace(/stroke-width="([\d.]+)"/g, (all, w) => `stroke-width="${num(w * by)}"`);

const small = (id, x, y, scale, by) =>
  `<g transform="translate(${x} ${y}) scale(${scale})">${bolder(parts.get(id)(), by)}</g>`;

const ground = (x1, x2) => line(`M${x1},96H${x2}`, 3, INK, { opacity: '.16' });

const sail = id => () =>
  ground(24, 100) +
  rod('M97,93V6', 4, C.woodDark) +
  dot(97, 5, 3.6, C.cheese, { stroke: INK, 'stroke-width': '2' }) +
  small(id, 14.4, -5, 0.468, 1.5);

const pennant = () =>
  ground(24, 60) +
  rod('M38,96V8', 4.4, C.woodDark) +
  dot(38, 7, 4, C.cheese, { stroke: INK, 'stroke-width': '2.2' }) +
  small('vimpel-stribet', -164, -4, 1.12, 0.95);

const net = () => {
  let mesh = '';
  for (let i = 0; i < 5; i++)
    mesh += `M${66 + i * 8},${34 + i * 2}Q${62 + i * 6},${58 + i * 2} ${78 + i * 2.6},${84 - i}`;
  for (let i = 0; i < 4; i++)
    mesh += `M${62 + i * 3},${46 + i * 10}Q${80},${54 + i * 9} ${106 - i * 5},${50 + i * 9}`;
  return (
    ground(20, 104) +
    soft('M60,30Q58,66 78,87Q92,92 98,76Q110,58 110,38Z', C.leafMid, { opacity: '.28' }) +
    line(mesh, 1.8, C.leafDark) +
    line('M60,32Q58,66 78,87Q92,92 98,76Q110,58 110,40', 3) +
    `<g transform="translate(78 62)">${shape('M-9,10L13,10V-7Q2,-6 -9,10Z', C.cheese, 2.4)}${dot(6, 4, 2.2, C.cheeseShade)}${dot(-1, 6, 1.4, C.cheeseShade)}</g>` +
    `<ellipse cx="85" cy="34" rx="26" ry="9" transform="rotate(8 85 34)" fill="none" stroke="${INK}" stroke-width="7.4"/><ellipse cx="85" cy="34" rx="26" ry="9" transform="rotate(8 85 34)" fill="none" stroke="${C.stone}" stroke-width="2.8"/>` +
    rod('M60,30L14,12', 5, C.wood) +
    rod('M28,17.500L12,11', 6, C.orange)
  );
};

const lantern = () =>
  ground(34, 86) +
  soft('M34,36L4,24V74L34,64ZM86,36L116,24V74L86,64Z', C.butter, { opacity: '.6' }) +
  line('M46,20Q60,-4 74,20', 3.4) +
  shape('M42,28Q44,14 60,13Q76,14 78,28Z', C.navy, 2.8) +
  shape('M41,28H79V76H41Z', C.butter, 3) +
  soft('M60,36Q72,50 66,62Q60,70 54,62Q48,50 60,36Z', '#FFFDF7') +
  line('M52,28V76M68,28V76', 2.6) +
  soft('M43,30H50V74H43Z', '#FFFFFF', { opacity: '.5' }) +
  shape('M36,75H84L80,94H40Z', C.navy, 2.8) +
  line('M44,81H60', 2.4, '#6377B0') +
  ring(60, 85, 4.4, C.cheese, 2) +
  line('M50,20q3,-3 7,-3', 2.4, '#6377B0');

const horn = () =>
  ground(20, 100) +
  shape('M34,56Q60,50 82,24Q90,14 96,14L100,72Q92,74 82,68Q60,64 36,70Z', C.cheese, 3) +
  soft('M37,68Q62,62 82,66.500Q91,72 98.500,70.500L98,56Q70,54 36,64Z', C.cheeseShade) +
  oblong(98, 43, 8, 30, -4, C.cheeseLight, 3) +
  oblong(98.5, 43, 4, 21, -4, C.plumDark, 2) +
  line('M46,57Q64,51 78,37', 3, C.cheeseLight) +
  shape('M14,56Q14,48 24,48Q36,50 36,63Q36,76 24,78Q14,78 14,70Z', C.red, 3) +
  line('M20,55q3,-3 7,-2', 2.6, '#F08A6E') +
  shape('M50,68H74L78,94H46Z', C.woodMid, 2.8) +
  line('M54,86H70', 2.2, C.woodDark) +
  line('M109,24l5,-5M111,43h5.500M109,61l5,5', 3, C.orange);

const figure = (id, x, y, scale) => () =>
  ground(24, 98) +
  shape('M24,96L20,80Q50,86 86,70L98,66Q96,84 84,96Z', C.crust, 2.8) +
  line('M26,86Q54,89 84,77', 2.6, C.crustLight) +
  small(id, x, y, scale, 1);

const hull = id => () =>
  small('mast', 8, 0, 0.306, 1.55) +
  small('sejl-ost', 8, 0, 0.306, 1.55) +
  small(id, 8, 0, 0.306, 1.75) +
  line('M4,89q7,-6 14,0t14,0 14,0 14,0 14,0 14,0 14,0 14,0', 2.6, C.sea);

const lamps = () =>
  ground(14, 106) +
  small('lygter-1', 10, 12, 0.325, 1.7) +
  small('lygter-1', 73, 12, 0.325, 1.7) +
  small('lygter-1', 43, 6, 0.345, 1.6);

const bench = () => ground(6, 114) + small('baenk-hav', 3, 27, 0.66, 1.15);

const flags = () => {
  const tones = [C.orange, C.cream, C.sky, C.cheese, '#FF9AC8'];
  const sag = t => [14 + 92 * t, 20 + Math.sin(t * Math.PI) * 26];
  return (
    ground(6, 114) +
    [12, 108]
      .map(
        x =>
          rod(`M${x},95V16`, 3.4, C.cream) +
          [28, 48, 68, 86].map(y => line(`M${x - 1.6},${y}l3.200,-6`, 3.4, C.orange)).join('') +
          dot(x, 13, 4, C.cheese, { stroke: INK, 'stroke-width': '2' }),
      )
      .join('') +
    tones
      .map((tone, i) => {
        const a = sag(i * 0.19 + 0.05);
        const b = sag(i * 0.19 + 0.2);
        return shape(
          `M${a.map(num)}L${b.map(num)}L${num((a[0] + b[0]) / 2 - (b[1] - a[1]) * 0.6)},${num((a[1] + b[1]) / 2 + 24)}Z`,
          tone,
          2.4,
        );
      })
      .join('') +
    line('M14,20Q60,72 106,20', 2.6)
  );
};

const stall = () => ground(6, 114) + small('ostebod', 7, -1, 0.408, 1.6);
const statue = () => ground(28, 94) + small('statue', 32, -2, 0.41, 1.6);

export default [
  ['vare-vimpel-stribet', VIEW, pennant],
  ['vare-sejl-rugbroed', VIEW, sail('sejl-rugbroed')],
  ['vare-net', VIEW, net],
  ['vare-lanterne', VIEW, lantern],
  ['vare-figur-and', VIEW, figure('figur-and', -262, -120, 1.05)],
  ['vare-sejl-stribet', VIEW, sail('sejl-stribet')],
  ['vare-horn', VIEW, horn],
  ['vare-sejl-dannebrog', VIEW, sail('sejl-dannebrog')],
  ['vare-figur-croissant', VIEW, figure('figur-croissant', -262, -120, 1.05)],
  ['vare-sejl-stjerner', VIEW, sail('sejl-stjerner')],
  ['vare-skrog-rugbroed', VIEW, hull('rugbroed')],
  ['vare-skrog-croissant', VIEW, hull('croissant')],
  ['vare-lygter', VIEW, lamps],
  ['vare-baenk', VIEW, bench],
  ['vare-flag', VIEW, flags],
  ['vare-ostebod', VIEW, stall],
  ['vare-statue', VIEW, statue],
];
export { small };
