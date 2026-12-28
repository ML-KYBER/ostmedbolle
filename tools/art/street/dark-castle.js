import { crease, parapet, pennant, poly, shade, spire } from './castle-kit.js';
import { piece } from './host.js';
import { WALL, bend, drawbridge, stoneEdge } from './moat.js';
import { CHEESE, CREAM, INK, LILAC, ORANGE, PAPER } from './paint.js';
import {
  DUSK_DEEP,
  DUSK_ROOF,
  DUSK_WALL,
  DUSK_WALL_DARK,
  DUSK_WALL_LIGHT,
  EMBER,
  GLOW,
  ember,
} from './shadowland.js';
import {
  box,
  curve,
  dot,
  drawn,
  line,
  num,
  oval,
  rect,
  ring,
  seeded,
  shape,
  soft,
  sparkle,
} from './shapes.js';

const nibSpire = (cx, baseY, half, h) => {
  const tip = baseY - h;
  const outline = [
    [cx - half * 0.78, baseY],
    [cx - half, baseY - h * 0.22],
    [cx - half * 0.92, baseY - h * 0.42],
    [cx - half * 0.36, baseY - h * 0.8],
    [cx, tip],
    [cx + half * 0.36, baseY - h * 0.8],
    [cx + half * 0.92, baseY - h * 0.42],
    [cx + half, baseY - h * 0.22],
    [cx + half * 0.78, baseY],
  ];
  return (
    shape(poly(outline), CHEESE, 3.6) +
    soft(
      poly([
        [cx + 3, baseY - 4],
        [cx + half * 0.74, baseY - 4],
        [cx + half * 0.94, baseY - h * 0.22],
        [cx + half * 0.86, baseY - h * 0.42],
        [cx + half * 0.33, baseY - h * 0.8],
        [cx + 3, tip + 8],
      ]),
      ORANGE,
      { opacity: '.5' },
    ) +
    line(`M${cx},${num(tip + 4)}L${cx},${num(baseY - h * 0.46)}`, 3.4) +
    ring(cx, baseY - h * 0.4, 8, DUSK_DEEP, 3) +
    line(
      `M${num(cx - half * 0.86)},${num(baseY - h * 0.2)}L${num(cx + half * 0.86)},${num(baseY - h * 0.2)}`,
      3.2,
    ) +
    line(
      `M${num(cx - half * 0.6)},${num(baseY - h * 0.5)}L${num(cx - half * 0.24)},${num(baseY - h * 0.78)}`,
      2.4,
      CREAM,
      { opacity: '.75' },
    ) +
    shape(
      box(cx - half * 0.84, baseY - 8, cx + half * 0.84, baseY + 8, seeded(7), 20, 0.6),
      DUSK_WALL_DARK,
      3.2,
    )
  );
};

const keyholePath = (x, y) =>
  `M${x - 4},${y - 2}A7,7 0 1 1 ${x + 4},${y - 2}L${x + 8},${y + 14}L${x - 8},${y + 14}Z`;

const lensWindow = (cx, cy, rr) =>
  ring(cx, cy, rr + 10, DUSK_WALL_DARK, 3.6) +
  ring(cx, cy, rr, '#1E2A44', 3.4) +
  ring(cx, cy, rr * 0.7, '#2F4D73', 2.6) +
  ring(cx, cy, rr * 0.42, '#4F86B8', 2.4) +
  dot(cx, cy, rr * 0.18, '#0F1626') +
  [0, 1, 2, 3, 4, 5]
    .map(k => {
      const a = (Math.PI * 2 * k) / 6 + 0.3;
      return line(
        `M${num(cx + Math.cos(a) * rr * 0.72)},${num(cy + Math.sin(a) * rr * 0.72)}L${num(cx + Math.cos(a + 0.9) * rr * 0.98)},${num(cy + Math.sin(a + 0.9) * rr * 0.98)}`,
        2,
        INK,
        { opacity: '.55' },
      );
    })
    .join('');

const glowWin = (random, cx, y, w, h) =>
  `<path d="M${num(cx - w / 2)},${num(y + h)}L${num(cx - w / 2)},${num(y + w / 2)}A${num(w / 2)},${num(w / 2)} 0 0 1 ${num(cx + w / 2)},${num(y + w / 2)}L${num(cx + w / 2)},${num(y + h)}Z" fill="${DUSK_DEEP}" stroke="${INK}" stroke-width="3.2" stroke-linejoin="round"/>`;

const glowFill = (cx, y, w, h) =>
  `<path d="M${num(cx - w / 2 + 4)},${num(y + h - 3)}L${num(cx - w / 2 + 4)},${num(y + w / 2)}A${num(w / 2 - 4)},${num(w / 2 - 4)} 0 0 1 ${num(cx + w / 2 - 4)},${num(y + w / 2)}L${num(cx + w / 2 - 4)},${num(y + h - 3)}Z" fill="${GLOW}"/>` +
  dot(cx, y + h * 0.6, w * 0.9, EMBER, { opacity: '.16' });

const page = (x, y, w, h, turn) =>
  `<g transform="rotate(${turn} ${num(x)} ${num(y)})">` +
  shape(
    poly([
      [x - w / 2, y - h / 2],
      [x + w / 2 - 6, y - h / 2],
      [x + w / 2, y - h / 2 + 6],
      [x + w / 2, y + h / 2],
      [x - w / 2, y + h / 2],
    ]),
    PAPER,
    2.4,
  ) +
  line(
    `M${num(x - w / 2 + 6)},${num(y - h / 2 + 10)}L${num(x + w / 2 - 8)},${num(y - h / 2 + 10)}M${num(x - w / 2 + 6)},${num(y - h / 2 + 18)}L${num(x + w / 2 - 6)},${num(y - h / 2 + 18)}M${num(x - w / 2 + 6)},${num(y - h / 2 + 26)}L${num(x + w / 4)},${num(y - h / 2 + 26)}`,
    1.8,
    INK,
    { opacity: '.5' },
  ) +
  '</g>';

const lavaMoat = gateX => {
  const r = seeded(401);
  const stones = [DUSK_WALL_LIGHT, DUSK_WALL];
  return (
    bend(0, 1, DUSK_WALL_LIGHT, EMBER) +
    bend(960, -1, DUSK_WALL_LIGHT, EMBER) +
    soft(rect(38, WALL, 922, 746), EMBER) +
    soft(`M62,${WALL}H898L888,713H72Z`, GLOW, { opacity: '.6' }) +
    line(`M62,${WALL}L898,${WALL}`, 3.4) +
    line('M44,726q14,-6 28,0M176,731q14,-6 28,0M300,722q14,-6 28,0', 2.6, GLOW) +
    line('M618,729q14,-6 28,0M742,721q14,-6 28,0M872,730q14,-6 28,0', 2.6, GLOW) +
    stoneEdge(r, 0, gateX - 80, stones) +
    stoneEdge(r, gateX + 80, 960, stones) +
    drawbridge(gateX, 50, 60, 640)
  );
};

export const darkCastle = () => {
  const r = seeded(223);
  const peaks = [
    [0, 760],
    [0, 470],
    [60, 400],
    [110, 430],
    [170, 330],
    [230, 400],
    [300, 360],
    [660, 360],
    [730, 390],
    [790, 310],
    [850, 410],
    [910, 370],
    [960, 430],
    [960, 760],
  ];
  const tower = (cx, top, spireH) =>
    shape(box(cx - 62, top, cx + 62, 760, r, 40, 1.4), DUSK_WALL, 3.6) +
    shade(cx + 18, top, cx + 62, 760, r, 0.16) +
    glowWin(r, cx, top + 70, 26, 58) +
    glowWin(r, cx, top + 190, 22, 48) +
    shape(box(cx - 70, top - 16, cx + 70, top + 2, r, 30, 1), DUSK_WALL_DARK, 3.4) +
    spire(r, cx, top - 10, 58, spireH, DUSK_ROOF, false) +
    line(
      `M${cx + 6},${top - 10 - spireH + 14}Q${cx + 26},${top - 10 - spireH * 0.45} ${cx + 52},${top - 16}`,
      2.6,
      LILAC,
      { opacity: '.8' },
    );
  const towerGlow = (cx, top) => glowFill(cx, top + 70, 26, 58);
  const keepTop = 220;
  const gateX = 480;
  return (
    soft(curve(oval(480, 300, 330, 250, 30)), LILAC, { opacity: '.16' }) +
    soft(curve(oval(480, 260, 200, 170, 30)), LILAC, { opacity: '.18' }) +
    shape(drawn(peaks, r, 26, 1.8), DUSK_DEEP, 3.2) +
    line('M60,400L46,452M170,330L152,392M790,310L774,370M910,370L898,410', 2.2, DUSK_WALL) +
    tower(170, 330, 150) +
    tower(790, 330, 150) +
    piece('vinduer-1', towerGlow(170, 330) + towerGlow(790, 330)) +
    shape(box(60, 500, 900, 760, r, 40, 1.8), DUSK_WALL, 3.6) +
    shade(560, 500, 900, 760, r, 0.14) +
    parapet(r, 60, 900, 468, 500, 520, 17, DUSK_WALL_LIGHT, false) +
    line('M90,560L120,548L150,566L180,552M780,566L810,550L840,564L870,552', 2.4, GLOW, {
      opacity: '.5',
    }) +
    shape(box(360, keepTop, 600, 760, r, 40, 1.6), DUSK_WALL_LIGHT, 3.8) +
    shade(500, keepTop, 600, 760, r, 0.14) +
    crease(480, keepTop + 4, 300) +
    parapet(r, 350, 610, keepTop - 32, keepTop, keepTop + 18, 7, DUSK_WALL_LIGHT, false) +
    nibSpire(480, keepTop - 26, 70, 196) +
    lensWindow(480, 330, 46) +
    piece(
      'linse',
      line('M452,306A40,40 0 0 1 494,292', 4, CREAM, { opacity: '.85' }) + dot(506, 296, 3, CREAM),
    ) +
    glowWin(r, 410, 396, 30, 60) +
    glowWin(r, 480, 390, 30, 66) +
    glowWin(r, 550, 396, 30, 60) +
    piece(
      'vinduer-2',
      glowFill(410, 396, 30, 60) + glowFill(480, 390, 30, 66) + glowFill(550, 396, 30, 60),
    ) +
    ring(gateX, 500, 30, CHEESE, 3.4) +
    ring(gateX, 500, 22, DUSK_DEEP, 2.6) +
    shape(keyholePath(gateX, 498), '#120E1C', 2.2) +
    piece(
      'noeglehul',
      dot(gateX, 500, 24, EMBER, { opacity: '.3' }) + soft(keyholePath(gateX, 498), GLOW),
    ) +
    `<path d="M${gateX - 64},760L${gateX - 64},652A64,64 0 0 1 ${gateX + 64},652L${gateX + 64},760Z" fill="${DUSK_WALL_DARK}" stroke="${INK}" stroke-width="3.6" stroke-linejoin="round"/>` +
    `<path d="M${gateX - 52},760L${gateX - 52},656A52,52 0 0 1 ${gateX + 52},656L${gateX + 52},760Z" fill="#1A1424" stroke="${INK}" stroke-width="3.2" stroke-linejoin="round"/>` +
    soft(
      `M${gateX - 46},760L${gateX - 46},660A46,46 0 0 1 ${gateX + 46},660L${gateX + 46},760Z`,
      EMBER,
      { opacity: '.55' },
    ) +
    soft(
      `M${gateX - 30},760L${gateX - 30},680A30,30 0 0 1 ${gateX + 30},680L${gateX + 30},760Z`,
      GLOW,
      { opacity: '.7' },
    ) +
    [-2, -1, 0, 1, 2]
      .map(k =>
        line(`M${gateX + k * 18},${num(612 + Math.abs(k) * 6)}L${gateX + k * 18},720`, 3, INK),
      )
      .join('') +
    line(`M${gateX - 50},650L${gateX + 50},650M${gateX - 50},690L${gateX + 50},690`, 3, INK) +
    lavaMoat(gateX) +
    piece('flag-1', pennant(386, 236, 110, LILAC, r)) +
    piece('flag-2', pennant(574, 236, 110, LILAC, r)) +
    piece(
      'sider',
      page(380, 120, 34, 40, -14) + page(590, 96, 30, 36, 12) + page(640, 168, 26, 32, -6),
    ) +
    piece('pen', sparkle(480, 6, 10, CREAM, 2.4)) +
    piece(
      'glod',
      ember(220, 686, 2.4) + ember(300, 666, 1.8) + ember(660, 682, 2.2) + ember(740, 664, 1.6),
    )
  );
};
