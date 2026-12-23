'use strict';
const H = require('./dele.js');
const { C, INK, CREAM, CHEESE, num, seeded, drawn, soft, line, dot, ring, shape, tint, town } = H;

const SIGNS = [
  'rundstykket',
  'kaiserbollen',
  'briochen',
  'smoerbollen',
  'havartien',
  'vesterhavsosten',
  'kardemommebollen',
  'hveden',
  'skolebollen',
  'fiberbollen',
  'tebirkesen',
  'cheddarbollen',
];
const NIGHT = '#1B2446';
const GOLD = '#FFD27A';

const circle = (r, cx = 400, cy = 400) =>
  `M${cx - r},${cy}a${r},${r} 0 1 0 ${2 * r},0a${r},${r} 0 1 0 ${-2 * r},0Z`;
const wheel = () => {
  const spokes = SIGNS.map((_, i) => {
    const angle = ((i + 0.5) * Math.PI) / 6;
    const at = r => `${num(400 + r * Math.cos(angle))},${num(400 + r * Math.sin(angle))}`;
    return `M${at(264)}L${at(376)}`;
  }).join('');
  const signs = SIGNS.map(
    (sign, i) =>
      `<g transform="rotate(${i * 30} 400 400) translate(357 37) scale(.86)">${town(`intro-horoskop-tegn-${sign}`).art}</g>`,
  ).join('');
  const beads = Array.from({ length: 36 }, (_, i) => {
    const angle = (i * Math.PI) / 18;
    return dot(400 + 383 * Math.cos(angle), 400 + 383 * Math.sin(angle), 3.6, i % 3 ? GOLD : CREAM);
  }).join('');
  return (
    soft(circle(396) + circle(246), NIGHT, { 'fill-rule': 'evenodd' }) +
    soft(circle(372) + circle(268), '#5B4B8A', { 'fill-rule': 'evenodd' }) +
    line(spokes, 4, NIGHT) +
    ring(400, 400, 394, 'none', 8) +
    ring(400, 400, 247, 'none', 8) +
    `<path d="${circle(371)}${circle(269)}" fill="none" stroke="${GOLD}" stroke-width="3.4"/>` +
    beads +
    signs
  );
};
const cat = eyes => () => {
  const r = seeded(3);
  const FUR = '#33272F';
  return (
    line('M176,250Q236,238 226,184Q220,154 196,160', 31) +
    line('M176,250Q236,238 226,184Q220,154 196,160', 22, FUR) +
    shape(
      drawn(
        [
          [84, 268],
          [78, 214],
          [96, 160],
          [120, 142],
          [144, 160],
          [166, 214],
          [184, 268],
        ],
        r,
        22,
        1.4,
      ),
      FUR,
      5.4,
    ) +
    shape(
      'M62,96L56,28L98,56Q120,50 142,56L184,28L178,96Q180,152 120,154Q60,152 62,96Z',
      FUR,
      5.4,
    ) +
    tint('M66,46L70,78L88,62ZM174,46L170,78L152,62Z', '#FF9AC8', 0.75) +
    line('M112,264V232M132,264V232', 4, INK, { opacity: '.7' }) +
    (eyes
      ? `<ellipse cx="94" cy="98" rx="16" ry="18" fill="${CHEESE}" stroke="${INK}" stroke-width="3.4"/>` +
        `<ellipse cx="146" cy="98" rx="16" ry="18" fill="${CHEESE}" stroke="${INK}" stroke-width="3.4"/>` +
        `<ellipse cx="95" cy="98" rx="4.6" ry="13" fill="${INK}"/><ellipse cx="145" cy="98" rx="4.6" ry="13" fill="${INK}"/>` +
        dot(99, 91, 3.6, '#FFFFFF') +
        dot(149, 91, 3.6, '#FFFFFF')
      : line('M78,98Q94,110 110,98M130,98Q146,110 162,98', 5, CHEESE)) +
    soft('M113,120H127L120,128Z', '#FF9AC8') +
    line('M120,128V134M120,134Q112,141 105,136M120,134Q128,141 135,136', 3.2, '#8B7A86') +
    line('M74,120L38,114M74,128L40,134M166,120L202,114M166,128L200,134', 2.6, CREAM, {
      opacity: '.75',
    }) +
    line('M92,158Q120,172 148,158', 11) +
    line('M92,158Q120,172 148,158', 6, C.red) +
    H.sparkle(120, 176, 13, CHEESE, 3)
  );
};
const swirl = () =>
  [0, 120, 240]
    .map(
      angle =>
        `<g transform="rotate(${angle} 300 300)">${
          line(
            'M300,300C330,250 420,262 424,346C428,452 268,484 196,392C118,290 206,132 352,136',
            20,
            '#C9A6F2',
            { opacity: '.5' },
          ) +
          line('M300,300C322,268 384,276 386,336C388,410 278,430 230,366', 11, '#FF9AC8', {
            opacity: '.65',
          })
        }</g>`,
    )
    .join('');
const glass = () =>
  ring(300, 300, 290, 'none', 14) +
  `<circle cx="300" cy="300" r="276" fill="none" stroke="#E4D6FF" stroke-width="9" opacity=".8"/>` +
  line('M92,214Q132,112 236,76', 24, '#FFFFFF', { opacity: '.75' }) +
  line('M80,274Q78,256 84,240', 22, '#FFFFFF', { opacity: '.6' });

module.exports = [
  ['hjul', '0 0 800 800', wheel],
  ['kat', '24 16 220 264', cat(true)],
  ['kat-lukket', '24 16 220 264', cat(false)],
  ['hvirvel', '0 0 600 600', swirl],
  ['glas', '0 0 600 600', glass],
  ['glimt', '0 0 100 100', () => H.star(CREAM)],
  ['stjerne', '0 0 100 100', () => H.star()],
];
