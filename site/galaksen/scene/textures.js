import { makeCanvas } from '../../assets/js/core/pictures.js';
import { bellCurve, seededRandom } from '../../assets/js/core/random.js';
import { planetTexture, softSpot, textureOf, weatherFrom } from '../../assets/js/core/textures.js';

const PALETTES = {
  floede: [
    [249, 243, 232],
    [238, 224, 196],
    [222, 205, 170],
    [255, 250, 240],
    [210, 190, 150],
  ],
  ost: [
    [255, 180, 63],
    [255, 205, 110],
    [224, 150, 40],
    [250, 225, 150],
    [200, 130, 30],
  ],
  orange: [
    [255, 99, 44],
    [224, 80, 29],
    [255, 140, 80],
    [190, 70, 30],
    [255, 170, 110],
  ],
  skorpe: [
    [130, 76, 40],
    [160, 104, 56],
    [100, 56, 28],
    [180, 100, 60],
    [80, 46, 24],
  ],
  ukendt: [
    [120, 116, 130],
    [150, 144, 158],
    [96, 92, 108],
    [170, 164, 176],
    [84, 80, 96],
  ],
};

const SKY_CLOUDS = [
  [0.3, 0.42, 0.3, 'rgba(60,30,110,.16)'],
  [0.7, 0.3, 0.26, 'rgba(150,40,110,.09)'],
  [0.55, 0.36, 0.18, 'rgba(255,99,44,.05)'],
  [0.18, 0.25, 0.22, 'rgba(40,60,130,.14)'],
  [0.9, 0.5, 0.2, 'rgba(40,60,130,.1)'],
];
const MILKY_WIDTH = 2048;
const MILKY_HEIGHT = 1024;

const bandAt = x =>
  MILKY_HEIGHT * (0.3 + 0.12 * Math.sin((x / MILKY_WIDTH) * Math.PI * 2)) +
  Math.sin((x / MILKY_WIDTH) * 14 + 0.6) * MILKY_HEIGHT * 0.03;

const paintHaze = (ctx, random) => {
  for (const [x, y, radius, color] of SKY_CLOUDS)
    softSpot(ctx, x * MILKY_WIDTH, y * MILKY_HEIGHT, radius * MILKY_WIDTH, color);
  for (let i = 0; i < 380; i++) {
    const x = random() * MILKY_WIDTH;
    const y = bandAt(x) + bellCurve(random) * MILKY_HEIGHT * 0.05;
    const radius = 30 + random() * 110;
    softSpot(ctx, x, y, radius, `rgba(255,232,210,${0.018 + random() * 0.03})`);
  }
};

const paintDust = (ctx, random) => {
  for (let i = 0; i < 15000; i++) {
    const x = random() * MILKY_WIDTH;
    const inBand = random() < 0.86;
    const y = inBand
      ? bandAt(x) + bellCurve(random) * MILKY_HEIGHT * 0.06
      : random() * MILKY_HEIGHT;
    const dot = random() < 0.06 ? 2 : 1;
    const green = (235 + random() * 20) | 0;
    const blue = (215 + random() * 40) | 0;
    const alpha = inBand ? 0.18 + random() * 0.35 : 0.05 + random() * 0.18;
    ctx.fillStyle = `rgba(255,${green},${blue},${alpha})`;
    ctx.fillRect(x, y, dot, dot);
  }
};

const paintDarkLanes = (ctx, random) => {
  for (let i = 0; i < 120; i++) {
    const x = random() * MILKY_WIDTH;
    const y = bandAt(x) + bellCurve(random) * MILKY_HEIGHT * 0.015;
    softSpot(ctx, x, y, 16 + random() * 60, 'rgba(3,4,10,.32)');
  }
};

export const skyTexture = () => {
  const random = seededRandom(11);
  const [canvas, ctx] = makeCanvas(MILKY_WIDTH, MILKY_HEIGHT);
  ctx.fillStyle = '#03040a';
  ctx.fillRect(0, 0, MILKY_WIDTH, MILKY_HEIGHT);
  ctx.globalCompositeOperation = 'lighter';
  paintHaze(ctx, random);
  paintDust(ctx, random);
  ctx.globalCompositeOperation = 'source-over';
  paintDarkLanes(ctx, random);
  const texture = textureOf(canvas);
  texture.anisotropy = 4;
  return texture;
};

export const surfaceOf = (priceClass, variant) =>
  planetTexture({
    width: 512,
    height: 256,
    palette: PALETTES[priceClass],
    weather: weatherFrom(seededRandom(100 + variant * 37 + priceClass.length)),
    grain: [0.035, 90],
  });
