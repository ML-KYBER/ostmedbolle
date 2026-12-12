import * as THREE from '../assets/three/three.module.min.js';
import { BOARD_COLOUR, hex, shade } from './bun-colours.js';
import { seededRandom } from './bun-shape.js';

const CRUMB_HOLES = {
  hvede: { count: 130, min: 2, max: 7 },
  fuldkorn: { count: 160, min: 1.5, max: 5 },
  surdej: { count: 90, min: 4, max: 16 },
  brioche: { count: 220, min: 1, max: 3.5 },
};
const SIZE = 256;

const makeCanvas = size => {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  return canvas;
};

const toTexture = canvas => {
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
};

export const createCrumbTexture = doughId => {
  const canvas = makeCanvas(SIZE);
  const ctx = canvas.getContext('2d');
  const random = seededRandom(doughId.length * 977 + doughId.charCodeAt(0));
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, SIZE, SIZE);
  const { count, min, max } = CRUMB_HOLES[doughId];
  for (let i = 0; i < count; i++) {
    const radius = min + (max - min) * random() ** 2;
    ctx.fillStyle = `rgba(120, 80, 40, ${0.1 + random() * 0.18})`;
    ctx.beginPath();
    ctx.ellipse(
      random() * SIZE,
      random() * SIZE,
      radius,
      radius * (0.55 + random() * 0.4),
      random() * Math.PI,
      0,
      Math.PI * 2,
    );
    ctx.fill();
  }
  if (doughId === 'fuldkorn') {
    for (let i = 0; i < 90; i++) {
      ctx.fillStyle = `rgba(70, 44, 22, ${0.35 + random() * 0.3})`;
      ctx.fillRect(random() * SIZE, random() * SIZE, 2, 1.2);
    }
  }
  return toTexture(canvas);
};

export const createBoardTexture = () => {
  const canvas = makeCanvas(512);
  const ctx = canvas.getContext('2d');
  const random = seededRandom(4242);
  ctx.fillStyle = hex(BOARD_COLOUR);
  ctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 70; i++) {
    const y = random() * 512;
    ctx.strokeStyle = hex(shade(BOARD_COLOUR, 0.82 + random() * 0.3));
    ctx.globalAlpha = 0.5;
    ctx.lineWidth = 1 + random() * 4;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.bezierCurveTo(
      170,
      y + random() * 14 - 7,
      340,
      y + random() * 14 - 7,
      512,
      y + random() * 8,
    );
    ctx.stroke();
  }
  return toTexture(canvas);
};

export const createShadowTexture = () => {
  const canvas = makeCanvas(128);
  const ctx = canvas.getContext('2d');
  const gradient = ctx.createRadialGradient(64, 64, 8, 64, 64, 62);
  gradient.addColorStop(0, 'rgba(43, 29, 20, 0.5)');
  gradient.addColorStop(1, 'rgba(43, 29, 20, 0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 128, 128);
  return toTexture(canvas);
};
