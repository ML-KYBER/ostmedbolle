import * as THREE from '../../assets/three/three.module.min.js';
import { seededRandom } from '../../assets/js/core/random.js';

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
const TURN = 6.283;

const gauss = random =>
  Math.sqrt(-2 * Math.log(random() || 1e-9)) * Math.cos(Math.PI * 2 * random());

const createCanvas = (width, height) => {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas;
};

const paintBlob = (ctx, x, y, radius, color) => {
  const gradient = ctx.createRadialGradient(x, y, 0, x, y, radius);
  gradient.addColorStop(0, color);
  gradient.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
};

const textureOf = canvas => {
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
};

export const glowTexture = () => {
  const canvas = createCanvas(256, 256);
  const ctx = canvas.getContext('2d');
  const gradient = ctx.createRadialGradient(128, 128, 0, 128, 128, 128);
  gradient.addColorStop(0, 'rgba(255,246,214,1)');
  gradient.addColorStop(0.16, 'rgba(255,214,120,.95)');
  gradient.addColorStop(0.42, 'rgba(255,140,50,.42)');
  gradient.addColorStop(1, 'rgba(255,99,44,0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 256, 256);
  return textureOf(canvas);
};

const MILKY_WIDTH = 2048;
const MILKY_HEIGHT = 1024;

const bandAt = x =>
  MILKY_HEIGHT * (0.3 + 0.12 * Math.sin((x / MILKY_WIDTH) * Math.PI * 2)) +
  Math.sin((x / MILKY_WIDTH) * 14 + 0.6) * MILKY_HEIGHT * 0.03;

const paintHaze = (ctx, random) => {
  for (const [x, y, radius, color] of SKY_CLOUDS)
    paintBlob(ctx, x * MILKY_WIDTH, y * MILKY_HEIGHT, radius * MILKY_WIDTH, color);
  for (let i = 0; i < 380; i++) {
    const x = random() * MILKY_WIDTH;
    const y = bandAt(x) + gauss(random) * MILKY_HEIGHT * 0.05;
    const radius = 30 + random() * 110;
    paintBlob(ctx, x, y, radius, `rgba(255,232,210,${0.018 + random() * 0.03})`);
  }
};

const paintDust = (ctx, random) => {
  for (let i = 0; i < 15000; i++) {
    const x = random() * MILKY_WIDTH;
    const inBand = random() < 0.86;
    const y = inBand ? bandAt(x) + gauss(random) * MILKY_HEIGHT * 0.06 : random() * MILKY_HEIGHT;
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
    const y = bandAt(x) + gauss(random) * MILKY_HEIGHT * 0.015;
    paintBlob(ctx, x, y, 16 + random() * 60, 'rgba(3,4,10,.32)');
  }
};

export const skyTexture = () => {
  const random = seededRandom(11);
  const canvas = createCanvas(MILKY_WIDTH, MILKY_HEIGHT);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#03040a';
  ctx.fillRect(0, 0, MILKY_WIDTH, MILKY_HEIGHT);
  ctx.globalCompositeOperation = 'lighter';
  paintHaze(ctx, random);
  paintDust(ctx, random);
  ctx.globalCompositeOperation = 'source-over';
  paintDarkLanes(ctx, random);
  return textureOf(canvas);
};

const cloudAt = (lat, lon, { phases, spotAt }) => {
  const value =
    lat * 11 +
    0.42 * Math.sin(lon * 2 + phases[0] + lat * 9) * Math.sin(lat * 21 + phases[1]) +
    0.14 * Math.sin(lon * 7 + lat * 46 + phases[2]) +
    0.05 * Math.sin(lon * 23 + lat * 90 + phases[3]);
  const spotX = (lon - spotAt) / 0.42;
  const spotY = (lat - 0.63) / 0.045;
  const spot = spotX * spotX + spotY * spotY;
  if (spot >= 1) return value;
  return value + (1 - spot) * 1.6 * Math.sin(Math.atan2(spotY, spotX) * 2 + spot * 5);
};

const colorAt = (palette, index) =>
  palette[((index % palette.length) + palette.length) % palette.length];

export const planetTexture = (priceClass, variant) => {
  const random = seededRandom(100 + variant * 37 + priceClass.length);
  const palette = PALETTES[priceClass];
  const width = 512;
  const height = 256;
  const canvas = createCanvas(width, height);
  const ctx = canvas.getContext('2d');
  const image = ctx.createImageData(width, height);
  const phases = Array.from({ length: 5 }, () => random() * TURN);
  const weather = { phases, spotAt: random() * TURN };
  for (let y = 0; y < height; y++) {
    const lat = y / height;
    for (let x = 0; x < width; x++) {
      const lon = (x / width) * TURN;
      const value = cloudAt(lat, lon, weather);
      const stripe = Math.floor(value);
      const fraction = value - stripe;
      const blend = fraction * fraction * (3 - 2 * fraction);
      const from = colorAt(palette, stripe);
      const to = colorAt(palette, stripe + 1);
      const grain = 1 + 0.035 * Math.sin(lat * 90 + lon * 3 + phases[4]);
      const offset = (y * width + x) * 4;
      for (let k = 0; k < 3; k++)
        image.data[offset + k] = Math.min(255, (from[k] + (to[k] - from[k]) * blend) * grain);
      image.data[offset + 3] = 255;
    }
  }
  ctx.putImageData(image, 0, 0);
  return textureOf(canvas);
};
