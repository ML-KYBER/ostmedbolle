'use strict';
const H = require('./haand.js');
const { C, INK, seeded, box, shape, soft, line, dot, ring } = H;
const { faint, oblong, rod } = H;

const VIEW = '0 0 340 330',
  MAST = 176;

const rudder = () =>
  shape('M22,214L10,216L4,280Q14,288 24,280Z', C.woodMid, 3) +
  soft('M17,216L12,282L23,279L22,216Z', C.woodDark) +
  rod('M14,212Q20,201 36,197', 4, C.wood);

const jolle = () => {
  const r = seeded(6601),
    seeds = [
      [48, 211, 8],
      [82, 217, 6],
      [116, 220, 2],
      [152, 221, -1],
      [190, 219, -5],
      [228, 214, -9],
      [264, 207, -13],
      [294, 199, -17],
    ];
  return (
    rudder() +
    shape('M22,210Q28,290 120,292H222Q294,288 318,200Q170,238 22,210Z', C.crust, 3.4) +
    soft('M34,250Q58,289 120,289.500H222Q272,287 297,246Q210,274 34,250Z', C.crustShade) +
    line('M64,272q14,8 34,9M214,281q26,-1 44,-14', 2.6, C.crustLight, { opacity: '.7' }) +
    shape(
      'M20,212Q26,227 38,231Q48,232 50,246Q54,258 62,246Q66,232 84,237Q102,240 106,240Q114,262 124,247Q134,238 156,239Q172,239 176,256Q182,268 190,253Q192,237 214,233Q230,232 234,246Q242,254 246,237Q252,222 276,216Q292,213 294,222Q302,225 306,208L316,198Q170,238 20,212Z',
      C.cheese,
      2.8,
    ) +
    line('M56,238v7M118,242v9M184,244v11M240,234v7', 2.6, C.cheeseLight) +
    line('M40,226Q96,236 140,237', 2.2, C.cheeseShade, { opacity: '.8' }) +
    shape(
      'M14,205Q18,192 32,198Q170,223 306,182Q323,180 323,192Q321,202 311,204Q170,243 24,217Q12,215 14,205Z',
      C.crustLight,
      3.2,
    ) +
    soft('M20,212Q170,240 316,199Q312,203 306,204.500Q166,240 28,216Z', C.crust) +
    line('M34,204Q90,215 140,216.500', 2.6, C.crumb) +
    seeds.map(([x, y, a]) => oblong(x, y - 1, 6.6, 3.4, a, C.seed, 1.5)).join('')
  );
};

const rugbroed = () => {
  const r = seeded(6607);
  const body = 'M20,206Q22,284 44,290Q160,298 262,290Q302,284 322,192Q176,232 20,206Z';
  const grains = Array.from({ length: 40 }, (_, i) => {
    const x = 34 + ((i * 53.7) % 262),
      low = 286 - Math.max(0, x - 240) * 0.75,
      top = 232 - Math.max(0, x - 210) * 0.2,
      y = top + ((i * 29.3) % 100) * 0.01 * (low - top - 6);
    return oblong(
      x,
      y,
      3.1,
      1.7,
      (i * 47) % 180,
      i % 3 === 0 ? C.crumb : i % 3 === 1 ? C.ryeDark : C.ryeLight,
    );
  }).join('');
  const house =
    shape(box(40, 142, 104, 214, r, 24, 0.8), C.trim, 3.2) +
    soft('M90,145H102V212H90Z', C.trimShade) +
    shape(box(32, 132, 112, 145, r, 24, 0.8), C.red, 3) +
    ring(70, 170, 13, 'var(--rude, #CFEAFA)', 2.8) +
    line('M63,166q2,-5 7,-6', 2.2, '#FFFFFF') +
    rod('M96,132V116', 4, C.stone) +
    line('M90,114h12', 5) +
    line('M46,196H84', 2, INK, { opacity: '.3' });
  return (
    rudder() +
    house +
    shape(body, C.rye, 3.4) +
    soft(
      'M27,248Q32,286 46,287.500Q160,295 261,287.500Q292,282 308,240Q180,268 27,248Z',
      C.ryeDark,
      { opacity: '.75' },
    ) +
    grains +
    shape(
      'M16,212Q28,206 40,214Q56,232 70,220Q88,212 100,226Q116,240 132,226Q150,216 166,230Q184,240 200,225Q216,214 232,224Q248,230 260,214Q276,202 288,209Q304,210 320,192L318,186Q170,228 18,204Z',
      C.leaf,
      2.8,
    ) +
    line('M44,212q8,10 18,8M106,224q8,8 18,3M172,226q10,6 20,-1M236,219q8,3 15,-3', 2, C.leafMid) +
    shape(
      'M14,196Q18,186 32,190Q170,214 304,174Q322,170 324,182Q322,194 310,197Q170,236 24,209Q12,207 14,196Z',
      C.butter,
      3.2,
    ) +
    soft('M19,203Q170,231 317,191Q314,195 308,196Q168,234 26,208Z', C.butterShade) +
    line('M34,197Q90,207 138,208M210,200Q250,193 280,184', 2.8, C.butterLight)
  );
};

const croissant = () => {
  const outline =
    'M22,186Q6,176 14,160Q26,150 36,162Q44,180 66,196Q112,220 176,220Q238,218 280,194Q300,180 304,164Q312,148 326,156Q338,168 322,188Q306,236 270,268Q226,294 168,294Q104,294 66,266Q34,236 22,186Z';
  const folds = [
    'M46,176Q30,204 40,232',
    'M84,205Q62,236 84,275',
    'M130,217Q112,252 128,289',
    'M176,220Q172,256 180,294',
    'M222,214Q238,248 230,284',
    'M264,202Q290,226 280,258',
    'M296,180Q316,192 316,206',
  ];
  const bands = [
    'M46,176Q30,204 40,232Q58,262 84,275Q62,236 84,205Q60,192 46,176Z',
    'M130,217Q112,252 128,289Q152,294 180,294Q172,256 176,220Q150,220 130,217Z',
    'M222,214Q238,248 230,284Q258,276 280,258Q290,226 264,202Q244,210 222,214Z',
  ];
  return (
    rudder() +
    shape(outline, C.crust, 3.4) +
    bands.map(d => soft(d, C.crustLight)).join('') +
    soft(
      'M44,238Q60,262 84,275Q128,293.500 176,292.500Q236,291 272,264.500Q290,248 302,226Q252,270 172,271Q92,270 44,238Z',
      C.crustShade,
      { opacity: '.62' },
    ) +
    line(folds.join(''), 2.8) +
    faint(
      'M60,206Q48,230 58,250M106,224Q92,252 104,276M154,232Q148,256 154,280M202,232Q210,254 206,278M246,222Q262,240 256,262',
      1.8,
      0.28,
    ) +
    line(
      'M52,186Q58,196 70,202M96,214Q108,219 122,221M188,224Q206,222 216,219M236,214Q250,208 260,202',
      3,
      C.crumb,
    ) +
    `<path d="${outline}" fill="none" stroke="${INK}" stroke-width="3.4"/>` +
    line('M20,166Q24,160 29,165M312,162Q318,158 322,164', 2.6, C.crustLight) +
    shape(
      'M86,205Q176,228 262,202Q256,212 240,216Q238,228 230,218Q176,232 124,222Q118,234 110,220Q94,216 86,205Z',
      C.cheese,
      2.4,
    )
  );
};

const mast = () =>
  line('M176,24Q256,104 316,186', 2.4) +
  line('M176,24Q98,110 30,196', 2.4, INK, { opacity: '.55' }) +
  rod('M176,222V16', 6.4, C.woodDark) +
  line('M178.500,210V30', 2, C.woodMid) +
  [92, 160].map(y => shape(`M171.500,${y}h9v7h-9Z`, C.rope, 1.8)).join('') +
  shape('M166,214H186L189,226H163Z', C.woodMid, 2.8) +
  dot(176, 12, 5.4, C.cheese, { stroke: INK, 'stroke-width': '2.6' });

const PENNANT = 'M180,16Q200,10 214,20T246,26L234,35L247,46Q228,42 212,42T180,44Z';
const redPennant = () =>
  shape(PENNANT, C.red, 2.8) +
  line('M188,22Q200,18 210,25', 2.4, '#F08A6E') +
  line('M180,14V47', 3.4);
const stripedPennant = () =>
  soft(PENNANT, C.cream) +
  soft(
    'M192,13.500Q202,13 209,17V42Q200,42 192,43ZM221,23.500Q230,26 237,26L234,35L237,42.800Q228,42 221,41.800Z',
    C.orange,
  ) +
  `<path d="${PENNANT}" fill="none" stroke="${INK}" stroke-width="2.8"/>` +
  line('M180,14V47', 3.4);

const duck = () =>
  shape(
    'M286,196Q276,176 290,166Q282,150 292,138Q306,126 320,138Q328,150 320,162Q334,176 322,190Q306,200 286,196Z',
    C.butter,
    3,
  ) +
  soft('M290,195Q308,198 321,189Q330,178 322,166Q322,186 290,195Z', C.butterShade) +
  shape('M320,144Q332,142 338,148Q334,155 321,154Z', C.orange, 2.6) +
  line('M323,149.500L333,148.500', 1.6) +
  dot(310, 144, 3.4, INK) +
  dot(309, 142.6, 1.2, '#FFFFFF') +
  line('M304,136.500L312,137.500', 2.2) +
  shape('M290,176Q298,168 308,176Q306,188 294,187Q288,184 290,176Z', C.butterShade, 2.4) +
  line('M296,134q-4,-8 3,-10M301,131q0,-6 5,-7', 2.6) +
  shape('M284,190Q304,202 326,186L328,196Q306,212 284,202Z', C.red, 2.6) +
  dot(306, 199, 2.6, C.cheese);

const goldCroissant = () =>
  shape(
    'M288,196Q278,168 292,150Q306,132 326,140Q336,146 330,154Q318,150 310,158Q300,170 308,186Q314,196 306,202Q294,206 288,196Z',
    C.cheese,
    3,
  ) +
  soft('M289,192Q282,170 294,153Q290,176 298,200Q292,200 289,192Z', C.cheeseShade) +
  line('M286,172L304,170M291,152L307,160M304,140L313,155M289,190L308,186', 2.4) +
  line('M297,146Q302,141 308,141M288,164q0,-4 2,-7', 2.4, C.cheeseLight) +
  shape('M284,194Q304,204 324,188L326,197Q306,212 284,204Z', C.navy, 2.6) +
  line('M331,128v-8M338,134l5,-5M322,128l-4,-7', 2.4, C.cheeseShade);

module.exports = [
  ['jolle', VIEW, jolle, true],
  ['rugbroed', VIEW, rugbroed, true],
  ['croissant', VIEW, croissant, true],
  ['mast', VIEW, mast, true],
  ['vimpel-roed', VIEW, redPennant, true],
  ['vimpel-stribet', VIEW, stripedPennant, true],
  ['figur-and', VIEW, duck, true],
  ['figur-croissant', VIEW, goldCroissant, true],
];
