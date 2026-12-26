import { TRAIN_ICON } from '../core/helpers.js';
import { createCanvas } from './canvas.js';
import { drawHatchTexture, drawPaperTexture } from './textures.js';

const INK = '#2B1D14';
const ORANGE = '#FF632C';
const CHEESE = '#FFB43F';
const CREAM = '#FFF9EE';
const SCORE_LABEL = {
  font: '700 12px "DM Sans", sans-serif',
  minWidth: 28,
  right: 57,
  top: 2,
  height: 20,
  fill: ORANGE,
};
const trainPath = new Path2D(TRAIN_ICON);
let bunImages = [];

export const loadMarkerAssets = async () => {
  bunImages = await Promise.all(
    [1, 2, 3, 4, 5, 6].map(async bunNumber => {
      const image = new Image();
      image.src = `../assets/bun-${bunNumber}.svg`;
      await image.decode();
      return image;
    }),
  );
  await document.fonts.load('700 13px "DM Sans"').catch(() => {});
};

const drawLabel = (ctx, text, { font, minWidth, right, top, height, fill, dashed }) => {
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
  if (dashed) ctx.setLineDash([3, 2]);
  ctx.beginPath();
  ctx.roundRect(left, top, width, height, height / 2);
  ctx.fill();
  ctx.stroke();
  if (dashed) ctx.setLineDash([]);
  ctx.fillStyle = INK;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, left + width / 2, top + height / 2 + 0.5);
};

const drawPlate = ctx => {
  ctx.fillStyle = INK;
  ctx.beginPath();
  ctx.ellipse(24, 49.5, 23, 5.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = CHEESE;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(24, 47.5, 23, 5.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
};

const drawBun = (ctx, bunNumber) => {
  ctx.save();
  ctx.shadowColor = 'rgba(43,29,20,.35)';
  ctx.shadowOffsetY = 2.5;
  ctx.shadowBlur = 3;
  ctx.drawImage(bunImages[bunNumber - 1], 1, 17, 46, 32.6);
  ctx.restore();
};

const drawPlacePin = (bunNumber, label, peoplesChoice, selected) => {
  const [canvas, ctx] = createCanvas(60, selected ? 56 : 54);
  if (selected) drawPlate(ctx);
  drawBun(ctx, bunNumber);
  if (peoplesChoice) {
    ctx.fillStyle = CHEESE;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(9, 43, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = INK;
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const radius = i % 2 ? 2.2 : 5;
      const angle = -Math.PI / 2 + (i * Math.PI) / 5;
      ctx.lineTo(9 + radius * Math.cos(angle), 43 + radius * Math.sin(angle));
    }
    ctx.fill();
  }
  if (label) drawLabel(ctx, label, SCORE_LABEL);
  return ctx.getImageData(0, 0, canvas.width, canvas.height);
};

const drawRouteStop = (bunNumber, number, label) => {
  const [canvas, ctx] = createCanvas(60, 54);
  drawBun(ctx, bunNumber);
  if (label) drawLabel(ctx, label, SCORE_LABEL);
  ctx.fillStyle = 'rgba(43,29,20,.35)';
  ctx.beginPath();
  ctx.arc(12, 41, 10.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = INK;
  ctx.strokeStyle = CREAM;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(10.5, 39.5, 10, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = CREAM;
  ctx.font = '700 12.5px "DM Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(number, 10.5, 40);
  return ctx.getImageData(0, 0, canvas.width, canvas.height);
};

const drawCluster = count => {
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
};

const drawCandidatePin = (bunNumber, label, selected) => {
  const [canvas, ctx] = createCanvas(60, 54);
  ctx.globalAlpha = selected ? 0.85 : 0.6;
  ctx.drawImage(bunImages[bunNumber - 1], 1, 17, 46, 32.6);
  ctx.globalAlpha = 1;
  ctx.beginPath();
  ctx.ellipse(24, 33.5, 23, 16.5, 0, 0, Math.PI * 2);
  ctx.strokeStyle = CREAM;
  ctx.lineWidth = 3.4;
  ctx.stroke();
  ctx.setLineDash([3.5, 2.5]);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.setLineDash([]);
  drawLabel(ctx, label, {
    font: '700 12px "DM Sans", sans-serif',
    minWidth: 24,
    right: 57,
    top: 2,
    height: 20,
    fill: CHEESE,
    dashed: true,
  });
  return ctx.getImageData(0, 0, canvas.width, canvas.height);
};

const drawSun = ctx => {
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.7;
  ctx.lineCap = 'round';
  ctx.fillStyle = CREAM;
  ctx.beginPath();
  ctx.arc(0, 0, 9.6, 0, 7);
  ctx.fill();
  ctx.stroke();
  for (let i = 0; i < 8; i++) {
    const angle = (i * Math.PI) / 4;
    ctx.beginPath();
    ctx.moveTo(Math.cos(angle) * 5.2, Math.sin(angle) * 5.2);
    ctx.lineTo(Math.cos(angle) * 6.8, Math.sin(angle) * 6.8);
    ctx.stroke();
  }
  ctx.fillStyle = CHEESE;
  ctx.beginPath();
  ctx.arc(0, 0, 3.4, 0, 7);
  ctx.fill();
  ctx.stroke();
};

const drawSunMark = () => {
  const [canvas, ctx] = createCanvas(22, 22);
  ctx.translate(11, 11);
  drawSun(ctx);
  return ctx.getImageData(0, 0, canvas.width, canvas.height);
};

const doughImages = [];

const drawDough = bunNumber => {
  const [width, height] = [34, 24];
  const [plain, plainCtx] = createCanvas(width, height);
  const [dough, ctx] = createCanvas(width, height);
  plainCtx.drawImage(bunImages[bunNumber - 1], 1.5, 1, 31, 22);
  plainCtx.globalCompositeOperation = 'source-atop';
  plainCtx.fillStyle = 'rgba(255,244,222,.58)';
  plainCtx.fillRect(0, 0, width, height);
  for (let i = 0; i < 12; i++) {
    const angle = (i * Math.PI) / 6;
    ctx.drawImage(plain, Math.cos(angle), Math.sin(angle), width, height);
  }
  ctx.globalCompositeOperation = 'source-in';
  ctx.fillStyle = 'rgba(43,29,20,.8)';
  ctx.fillRect(0, 0, width, height);
  ctx.globalCompositeOperation = 'source-over';
  ctx.drawImage(plain, 0, 0, width, height);
  return dough;
};

const drawUnvisitedPin = (bunNumber, label, { isSunny, isSelected }) => {
  const dough = (doughImages[bunNumber] ??= drawDough(bunNumber));
  const [canvas, ctx] = createCanvas(46, isSelected ? 42 : 40);
  if (isSelected) {
    ctx.save();
    ctx.translate(2.8, 3.5);
    ctx.scale(0.674, 0.674);
    drawPlate(ctx);
    ctx.restore();
  }
  ctx.shadowColor = 'rgba(43,29,20,.35)';
  ctx.shadowOffsetY = 2;
  ctx.shadowBlur = 3;
  ctx.drawImage(dough, 2, 14, 34, 24);
  ctx.shadowColor = 'transparent';
  if (label)
    drawLabel(ctx, label, {
      font: '700 10.5px "DM Sans", sans-serif',
      minWidth: 24,
      right: 43,
      top: 1.5,
      height: 16.5,
      fill: CREAM,
    });
  if (isSunny) {
    ctx.translate(9, 14);
    ctx.scale(0.8, 0.8);
    drawSun(ctx);
  }
  return ctx.getImageData(0, 0, canvas.width, canvas.height);
};

const drawStationBadge = code => {
  const selected = code.endsWith('!');
  const types = selected ? code.slice(0, -1) : code;
  const radius = 8;
  const spacing = 13;
  const [canvas, ctx] = createCanvas(2 * radius + (types.length - 1) * spacing + 4, 2 * radius + 4);
  for (let i = 0; i < types.length; i++) {
    const x = 1 + radius + i * spacing;
    const y = 1 + radius;
    ctx.fillStyle = INK;
    ctx.beginPath();
    ctx.arc(x + 1.5, y + 1.5, radius - 0.5, 0, 7);
    ctx.fill();
    ctx.fillStyle = selected ? CHEESE : CREAM;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(x, y, radius - 0.8, 0, 7);
    ctx.fill();
    ctx.stroke();
    if (types[i] === 'T') {
      ctx.save();
      ctx.translate(x - 5.4, y - 5.5);
      ctx.scale(0.45, 0.45);
      ctx.lineWidth = 2.8;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.stroke(trainPath);
      ctx.restore();
    } else {
      ctx.fillStyle = INK;
      ctx.font = '700 10px "DM Sans", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(types[i], x, y + 0.6);
    }
  }
  return ctx.getImageData(0, 0, canvas.width, canvas.height);
};

export const createMarkerImage = id => {
  const kind = id[0];
  if (kind === 'p' || kind === 'v') {
    const [bunNumber, label] = id.slice(1).split(':');
    return drawPlacePin(+bunNumber, label.replace('*', ''), label.endsWith('*'), kind === 'v');
  }
  if (kind === 'c') return drawCluster(+id.slice(1));
  if (kind === 'g') {
    const [bunNumber, label] = id.slice(1).split(':');
    return drawCandidatePin(+bunNumber, label.replace('!', ''), label.endsWith('!'));
  }
  if (kind === 'f') {
    const [bunNumber, label] = id.slice(1).split(':');
    return drawUnvisitedPin(+bunNumber, label.replace(/[*!]/g, ''), {
      isSunny: label.includes('*'),
      isSelected: label.endsWith('!'),
    });
  }
  if (kind === 'r') {
    const [bunNumber, number, label] = id.slice(1).split(':');
    return drawRouteStop(+bunNumber, number, label);
  }
  if (kind === 't') return drawStationBadge(id.slice(1));
  if (id === 'sol') return drawSunMark();
  if (kind === 'm')
    return (id.startsWith('mpapir') ? drawPaperTexture : drawHatchTexture)(id.endsWith('nat'));
  return null;
};
