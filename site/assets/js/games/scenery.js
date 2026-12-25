import { ctx } from '../core/dom.js';
import { NIGHT, night, sceneColors } from './colors.js';
import { state } from '../core/state.js';
import { stage, stageTop } from './stage.js';

const FULL = Math.PI * 2;
const layers = new Map();

function layer(name, paint, top) {
  const dark = night();
  const width = stage.width;
  const height = stage.height;
  const ratio = Math.min(2, state.pixelRatio * stage.scale);
  const key = `${width}x${height}@${ratio}:${dark}:${top}`;
  const cached = layers.get(name);
  if (cached && cached.key === key) return cached.canvas;
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(width * ratio);
  canvas.height = Math.ceil(height * ratio);
  const context = canvas.getContext('2d');
  context.scale(ratio, ratio);
  context.lineJoin = 'round';
  context.lineCap = 'round';
  paint(context, width, height, sceneColors(), top);
  layers.set(name, { key, canvas });
  return canvas;
}

const outlined = (context, colors, fill, path, lineWidth = 2.5) => {
  context.fillStyle = fill;
  context.fill(path);
  context.lineWidth = lineWidth;
  context.strokeStyle = colors.ink;
  context.stroke(path);
};

const roundBox = (x, y, width, height, radius) => {
  const path = new Path2D();
  path.roundRect(x, y, width, height, radius);
  return path;
};

function drawVeil(context, width, height, colors) {
  context.globalAlpha = colors.veil;
  context.fillStyle = colors.base;
  context.fillRect(0, 0, width, height);
  context.globalAlpha = 1;
}

function skyGradient(context, colors, top, bottom) {
  const gradient = context.createLinearGradient(0, top, 0, bottom);
  gradient.addColorStop(0, colors.skyHigh);
  gradient.addColorStop(1, colors.sky);
  return gradient;
}

function drawTiles(context, colors, top, bottom, width, size) {
  context.fillStyle = colors.tile;
  context.fillRect(0, top, width, bottom - top);
  context.fillStyle = colors.grout;
  for (let row = 0, y = top; y < bottom; row++, y += size / 2) {
    context.fillRect(0, y, width, 2);
    for (let x = (row % 2) * (size / 2); x < width; x += size) context.fillRect(x, y, 2, size / 2);
  }
}

function drawWindowView(context, colors, x, y, width, height) {
  context.fillStyle = skyGradient(context, colors, y, y + height);
  context.fillRect(x, y, width, height);
  context.fillStyle = colors.roofs;
  for (let i = 0, roofX = x - 10; roofX < x + width; i++) {
    const roofWidth = 34 + ((i * 37) % 40);
    const roofHeight = height * (0.16 + ((i * 53) % 30) / 100);
    context.fillRect(roofX, y + height - roofHeight, roofWidth, roofHeight);
    roofX += roofWidth + 6;
  }
  context.fillStyle = colors.cloud;
  if (colors === NIGHT) {
    for (let i = 0; i < 7; i++)
      context.fillRect(x + ((i * 61) % width), y + 10 + ((i * 29) % (height * 0.45)), 2.5, 2.5);
    return;
  }
  for (const [shareX, shareY, size] of [
    [0.3, 0.25, 1],
    [0.72, 0.4, 0.8],
  ]) {
    const cloudX = x + width * shareX;
    const cloudY = y + height * shareY;
    context.beginPath();
    context.ellipse(cloudX, cloudY, 26 * size, 9 * size, 0, 0, FULL);
    context.ellipse(cloudX + 14 * size, cloudY - 6 * size, 16 * size, 10 * size, 0, 0, FULL);
    context.fill();
  }
}

function drawWindow(context, colors, x, y, width, height) {
  const frame = roundBox(x - 10, y - 10, width + 20, height + 20, 10);
  context.fillStyle = colors.ink;
  context.fill(roundBox(x - 6, y - 6, width + 20, height + 20, 10));
  outlined(context, colors, colors.wood, frame);
  const glass = roundBox(x, y, width, height, 4);
  context.save();
  context.clip(glass);
  drawWindowView(context, colors, x, y, width, height);
  context.restore();
  context.lineWidth = 2.5;
  context.strokeStyle = colors.ink;
  context.stroke(glass);
  context.lineWidth = 5;
  context.strokeStyle = colors.wood;
  context.beginPath();
  context.moveTo(x + width / 2, y);
  context.lineTo(x + width / 2, y + height);
  context.moveTo(x, y + height / 2);
  context.lineTo(x + width, y + height / 2);
  context.stroke();
}

function drawShelf(context, colors, left, y, shelfWidth) {
  const right = left + shelfWidth;
  const box = (fill, ...shape) => outlined(context, colors, fill, roundBox(...shape), 2);
  outlined(context, colors, colors.wood, roundBox(left, y, shelfWidth, 9, 3));
  for (const bracketX of [left + 12, right - 22]) box(colors.woodDark, bracketX, y + 9, 10, 16, 2);
  let x = left + 10;
  let i = 0;
  while (x < right - 34) {
    const width = 22 + ((i * 7) % 12);
    const height = 30 + ((i * 11) % 18);
    if (i % 3 === 2) {
      box(colors.sack, x, y - height * 0.55, width + 16, height * 0.55, 5);
      box(colors.woodDark, x + 4, y - height * 0.55 - 5, width + 8, 6, 2);
      x += width + 28;
    } else {
      box(colors.jars[i % colors.jars.length], x, y - height, width, height, 6);
      box(colors.woodDark, x - 2, y - height - 6, width + 4, 7, 2);
      x += width + 12;
    }
    i++;
  }
}

function drawOven(context, colors, x, y, width, height) {
  const corners = [width / 2, width / 2, 8, 8];
  const right = x + width;
  const bottom = y + height;
  context.fillStyle = colors.ink;
  context.fill(roundBox(x + 5, y + 5, width, height, corners));
  const body = roundBox(x, y, width, height, corners);
  outlined(context, colors, colors.brick, body);
  context.save();
  context.clip(body);
  context.fillStyle = colors.brickDark;
  const firstRow = y + width * 0.3;
  for (let row = 0, brickY = firstRow; brickY < bottom; row++, brickY += 14)
    for (let brickX = x + (row % 2) * 14; brickX < right; brickX += 28)
      context.fillRect(brickX, brickY, 2, 14);
  for (let rowY = firstRow; rowY < bottom; rowY += 14) context.fillRect(x, rowY, width, 2);
  context.restore();
  const mouth = new Path2D();
  const mouthWidth = width * 0.56;
  const mouthX = x + (width - mouthWidth) / 2;
  const mouthY = bottom - 10;
  mouth.moveTo(mouthX, mouthY);
  mouth.lineTo(mouthX, mouthY - mouthWidth * 0.35);
  mouth.arc(mouthX + mouthWidth / 2, mouthY - mouthWidth * 0.35, mouthWidth / 2, Math.PI, 0);
  mouth.lineTo(mouthX + mouthWidth, mouthY);
  mouth.closePath();
  const fireX = mouthX + mouthWidth / 2;
  const glow = context.createRadialGradient(fireX, mouthY, 4, fireX, mouthY, mouthWidth * 0.8);
  glow.addColorStop(0, colors.glow);
  glow.addColorStop(1, colors.brickDark);
  outlined(context, colors, glow, mouth);
}

function paintBakery(context, width, height, colors) {
  context.fillStyle = colors.wall;
  context.fillRect(0, 0, width, height);
  drawTiles(context, colors, height * 0.6, height, width, 36);
  outlined(context, colors, colors.wood, roundBox(-6, height * 0.6 - 6, width + 12, 10, 3));
  const portrait = height > width;
  const windowWidth = portrait ? width * 0.5 : Math.min(width * 0.34, height * 0.44);
  const windowHeight = windowWidth * (portrait ? 0.9 : 0.78);
  drawWindow(context, colors, width * 0.07, height * 0.12, windowWidth, windowHeight);
  const shelfX = width * 0.62;
  const shelfWidth = width - shelfX - width * 0.05;
  drawShelf(context, colors, shelfX, height * (portrait ? 0.2 : 0.25), shelfWidth);
  drawShelf(context, colors, shelfX, height * (portrait ? 0.32 : 0.44), shelfWidth);
  const ovenWidth = portrait ? width * 0.36 : Math.min(width * 0.24, 230);
  drawOven(context, colors, width * 0.5 - ovenWidth / 2, height * 0.5, ovenWidth, height * 0.4);
  drawVeil(context, width, height, colors);
}

function drawPansOnRail(context, colors, railX, railY, width) {
  outlined(context, colors, colors.woodDark, roundBox(railX, railY, width * 0.2, 7, 3), 2);
  for (let i = 0; i < 3; i++) {
    const x = railX + 18 + i * width * 0.06;
    context.lineWidth = 2.5;
    context.strokeStyle = colors.ink;
    context.beginPath();
    context.moveTo(x, railY + 6);
    context.lineTo(x, railY + 52 + i * 8);
    context.stroke();
    context.beginPath();
    context.ellipse(x, railY + 66 + i * 8, 13, 17, 0, 0, FULL);
    context.fillStyle = colors.jars[i];
    context.fill();
    context.stroke();
  }
}

function paintKitchen(context, width, height, colors) {
  context.fillStyle = colors.wall;
  context.fillRect(0, 0, width, height);
  drawTiles(context, colors, height * 0.08, height, width, 44);
  outlined(context, colors, colors.woodDark, roundBox(-6, -10, width + 12, height * 0.08 + 10, 3));
  const portrait = height > width;
  const windowWidth = portrait ? width * 0.6 : Math.min(width * 0.4, 380);
  const windowX = (width - windowWidth) / 2;
  drawWindow(context, colors, windowX, height * 0.16, windowWidth, windowWidth * 0.75);
  const railX = width * (portrait ? 0.08 : 0.06);
  drawPansOnRail(context, colors, railX, height * (portrait ? 0.5 : 0.22), width);
  drawVeil(context, width, height, colors);
}

function paintSky(context, width, height, colors) {
  context.fillStyle = skyGradient(context, colors, 0, height);
  context.fillRect(0, 0, width, height);
  context.fillStyle = colors.cloud;
  for (let i = 0; i < 9; i++) {
    const x = (i * 211) % width;
    const y = (i * 137) % (height * 0.9);
    if (colors === NIGHT) context.fillRect(x, y, 2.5, 2.5);
    else {
      context.beginPath();
      context.ellipse(x, y, 34, 10, 0, 0, FULL);
      context.fill();
    }
  }
  drawVeil(context, width, height, colors);
}

function paintFelt(context, width, height, colors, top) {
  context.fillStyle = colors.felt;
  context.fillRect(0, top, width, height - top);
  context.fillStyle = colors.feltMark;
  for (let row = 0, y = top + 18; y < height; row++, y += 28)
    for (let x = (row % 2) * 24 + 12; x < width; x += 48) {
      context.beginPath();
      context.moveTo(x, y - 5);
      context.lineTo(x + 5, y);
      context.lineTo(x, y + 5);
      context.lineTo(x - 5, y);
      context.fill();
    }
}

const PAINTERS = { bakery: paintBakery, kitchen: paintKitchen, sky: paintSky, felt: paintFelt };

export function drawScenery(name, y = 0) {
  const top = name === 'felt' ? Math.round(stageTop()) : 0;
  const image = layer(name, PAINTERS[name], top);
  ctx.drawImage(image, 0, y, stage.width, stage.height);
}

export function drawRisingKitchen(rise) {
  const shift = Math.max(0, rise);
  drawScenery('kitchen', shift);
  if (shift <= 0) return;
  const above = shift - stage.height;
  drawScenery('sky', above);
  if (above <= 0) return;
  const colors = sceneColors();
  ctx.fillStyle = colors.skyHigh;
  ctx.fillRect(0, 0, stage.width, above);
  drawVeil(ctx, stage.width, above, colors);
}
