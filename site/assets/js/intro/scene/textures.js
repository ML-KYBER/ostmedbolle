import * as THREE from '../../../three/three.module.min.js';
import { makeCanvas } from '../../core/pictures.js';
import { bellCurve } from '../../core/random.js';
import { softSpot, textureOf } from '../../core/textures.js';

export const skyTexture = () => {
  const width = 2048;
  const height = 1464;
  const [canvas, ctx] = makeCanvas(width, height);
  const milkyWay = x =>
    height * (0.12 + (0.42 * x) / width) + Math.sin((x / width) * 5.2 + 0.6) * height * 0.04;
  ctx.fillStyle = '#03040a';
  ctx.fillRect(0, 0, width, height);
  ctx.globalCompositeOperation = 'lighter';
  for (const [x, y, radius, color] of [
    [0.3, 0.42, 0.34, 'rgba(60,30,110,.16)'],
    [0.7, 0.24, 0.3, 'rgba(150,40,110,.09)'],
    [0.55, 0.36, 0.2, 'rgba(255,99,44,.05)'],
    [0.18, 0.2, 0.26, 'rgba(40,60,130,.14)'],
  ])
    softSpot(ctx, x * width, y * height, radius * width, color);
  for (let i = 0; i < 320; i++) {
    const x = Math.random() * width;
    softSpot(
      ctx,
      x,
      milkyWay(x) + bellCurve() * height * 0.045,
      30 + Math.random() * 120,
      `rgba(255,232,210,${0.018 + Math.random() * 0.03})`,
    );
  }
  for (let i = 0; i < 13000; i++) {
    const x = Math.random() * width;
    const inMilkyWay = Math.random() < 0.86;
    const y = inMilkyWay ? milkyWay(x) + bellCurve() * height * 0.05 : Math.random() * height;
    const dotSize = Math.random() < 0.06 ? 2 : 1;
    ctx.fillStyle = `rgba(255,${(235 + Math.random() * 20) | 0},${(215 + Math.random() * 40) | 0},${inMilkyWay ? 0.18 + Math.random() * 0.35 : 0.05 + Math.random() * 0.18})`;
    ctx.fillRect(x, y, dotSize, dotSize);
  }
  ctx.globalCompositeOperation = 'source-over';
  for (let i = 0; i < 110; i++) {
    const x = Math.random() * width;
    softSpot(
      ctx,
      x,
      milkyWay(x) + bellCurve() * height * 0.012,
      16 + Math.random() * 60,
      'rgba(3,4,10,.32)',
    );
  }
  const texture = textureOf(canvas);
  texture.anisotropy = 4;
  return texture;
};

export const roomTexture = () => {
  const width = 256;
  const height = 128;
  const [canvas, ctx] = makeCanvas(width, height);
  ctx.fillStyle = '#05060c';
  ctx.fillRect(0, 0, width, height);
  ctx.globalCompositeOperation = 'lighter';
  softSpot(ctx, width * 0.2, height * 0.3, 38, 'rgba(255,214,150,.95)');
  softSpot(ctx, width * 0.2, height * 0.3, 10, 'rgba(255,250,235,1)');
  softSpot(ctx, width * 0.35, height * 0.82, 70, 'rgba(255,140,70,.35)');
  softSpot(ctx, width * 0.75, height * 0.45, 90, 'rgba(70,90,160,.25)');
  const texture = textureOf(canvas);
  texture.mapping = THREE.EquirectangularReflectionMapping;
  return texture;
};
