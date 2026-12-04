import { PIXEL_RATIO, createCanvas, createTexture } from './map-textures.js';

const INK = '#2B1D14';
const ORANGE = '#FF632C';
const CHEESE = '#FFB43F';
const BUNS = 6;
let bunImages = [];

export async function loadMarkerAssets() {
  if (bunImages.length) return;
  bunImages = await Promise.all(
    Array.from({ length: BUNS }, async (_, index) => {
      const image = new Image();
      image.src = `/assets/art/bun-${index + 1}.svg`;
      await image.decode();
      return image;
    }),
  );
  await document.fonts.load('700 13px "DM Sans"').catch(() => {});
}

function drawLabel(ctx, text, { font, minWidth, right, top, height, fill }) {
  ctx.font = font;
  const width = Math.max(minWidth, ctx.measureText(text).width + 14);
  const left = right - width;
  ctx.fillStyle = INK;
  ctx.beginPath();
  ctx.roundRect(left + 2, top + 2, width, height, height / 2);
  ctx.fill();
  ctx.fillStyle = fill;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(left, top, width, height, height / 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = INK;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, left + width / 2, top + height / 2 + 0.5);
}

function drawPlacePin(bunNumber, label) {
  const [canvas, ctx] = createCanvas(60, 54);
  ctx.save();
  ctx.shadowColor = 'rgba(43,29,20,.35)';
  ctx.shadowOffsetY = 2.5;
  ctx.shadowBlur = 3;
  ctx.drawImage(bunImages[bunNumber - 1], 1, 17, 46, 32.6);
  ctx.restore();
  if (label) {
    drawLabel(ctx, label, {
      font: '700 12px "DM Sans", sans-serif',
      minWidth: 28,
      right: 57,
      top: 2,
      height: 20,
      fill: ORANGE,
    });
  }
  return ctx.getImageData(0, 0, canvas.width, canvas.height);
}

function drawCluster(count) {
  const [canvas, ctx] = createCanvas(64, 56);
  ctx.save();
  ctx.shadowColor = 'rgba(43,29,20,.3)';
  ctx.shadowOffsetY = 2;
  ctx.shadowBlur = 3;
  ctx.drawImage(bunImages[2], 1, 24, 38, 27);
  ctx.drawImage(bunImages[4], 23, 24, 38, 27);
  ctx.drawImage(bunImages[0], 10, 8, 42, 29.8);
  ctx.restore();
  drawLabel(ctx, String(count), {
    font: '700 13px "DM Sans", sans-serif',
    minWidth: 24,
    right: 62,
    top: 33,
    height: 21,
    fill: CHEESE,
  });
  return ctx.getImageData(0, 0, canvas.width, canvas.height);
}

export function createMarkerImage(id) {
  const kind = id[0];
  if (kind === 'p') {
    const [bunNumber, label] = id.slice(1).split(':');
    return drawPlacePin(Number(bunNumber), label);
  }
  if (kind === 'c') return drawCluster(Number(id.slice(1)));
  if (kind === 'm') return createTexture(id);
  return null;
}

export { PIXEL_RATIO };
