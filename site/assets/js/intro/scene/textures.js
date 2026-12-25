import * as THREE from '../../../three/three.module.min.js';

export const createDrawing = (width, height) => {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return [canvas, canvas.getContext('2d')];
};

export const colorTexture = canvas => {
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
};

export const glowTexture = () => {
  const [canvas, ctx] = createDrawing(256, 256);
  const gradient = ctx.createRadialGradient(128, 128, 0, 128, 128, 128);
  gradient.addColorStop(0, 'rgba(255,246,214,1)');
  gradient.addColorStop(0.16, 'rgba(255,214,120,.95)');
  gradient.addColorStop(0.42, 'rgba(255,140,50,.42)');
  gradient.addColorStop(1, 'rgba(255,99,44,0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 256, 256);
  return colorTexture(canvas);
};

const bellCurve = () =>
  Math.sqrt(-2 * Math.log(Math.random() || 1e-9)) * Math.cos(Math.PI * 2 * Math.random());

const softSpot = (ctx, x, y, radius, color) => {
  const gradient = ctx.createRadialGradient(x, y, 0, x, y, radius);
  gradient.addColorStop(0, color);
  gradient.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
};

export const skyTexture = () => {
  const width = 2048;
  const height = 1464;
  const [canvas, ctx] = createDrawing(width, height);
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
    const x = Math.random() * width,
      inMilkyWay = Math.random() < 0.86,
      y = inMilkyWay ? milkyWay(x) + bellCurve() * height * 0.05 : Math.random() * height,
      dotSize = Math.random() < 0.06 ? 2 : 1;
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
  const texture = colorTexture(canvas);
  texture.anisotropy = 4;
  return texture;
};

export const roomTexture = () => {
  const width = 256;
  const height = 128;
  const [canvas, ctx] = createDrawing(width, height);
  ctx.fillStyle = '#05060c';
  ctx.fillRect(0, 0, width, height);
  ctx.globalCompositeOperation = 'lighter';
  softSpot(ctx, width * 0.2, height * 0.3, 38, 'rgba(255,214,150,.95)');
  softSpot(ctx, width * 0.2, height * 0.3, 10, 'rgba(255,250,235,1)');
  softSpot(ctx, width * 0.35, height * 0.82, 70, 'rgba(255,140,70,.35)');
  softSpot(ctx, width * 0.75, height * 0.45, 90, 'rgba(70,90,160,.25)');
  const texture = colorTexture(canvas);
  texture.mapping = THREE.EquirectangularReflectionMapping;
  return texture;
};
