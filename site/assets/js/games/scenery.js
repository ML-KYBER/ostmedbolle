import { ctx } from '../core/dom.js';
import { NIGHT, night, sceneColors } from './colors.js';
import { state } from '../core/state.js';
import { stage, stageTop } from './stage.js';

const layers = new Map();

function layer(name, paint, top) {
  const dark = night(),
    width = stage.width,
    height = stage.height,
    ratio = Math.min(2, state.pixelRatio * stage.scale),
    key = `${width}x${height}@${ratio}:${dark}:${top}`,
    cached = layers.get(name);
  if (cached && cached.key === key) return cached.canvas;
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(width * ratio);
  canvas.height = Math.ceil(height * ratio);
  const c = canvas.getContext('2d');
  c.scale(ratio, ratio);
  c.lineJoin = 'round';
  c.lineCap = 'round';
  paint(c, width, height, sceneColors(), top);
  layers.set(name, { key, canvas });
  return canvas;
}

const outlined = (c, colors, fill, path, width = 2.5) => {
  c.fillStyle = fill;
  c.fill(path);
  c.lineWidth = width;
  c.strokeStyle = colors.ink;
  c.stroke(path);
};

const roundBox = (x, y, w, h, r) => {
  const path = new Path2D();
  path.roundRect(x, y, w, h, r);
  return path;
};

function tiles(c, colors, y0, y1, width, size) {
  c.fillStyle = colors.tile;
  c.fillRect(0, y0, width, y1 - y0);
  c.fillStyle = colors.grout;
  for (let row = 0, y = y0; y < y1; row++, y += size / 2) {
    c.fillRect(0, y, width, 2);
    for (let x = (row % 2) * (size / 2); x < width; x += size) c.fillRect(x, y, 2, size / 2);
  }
}

function skyWindow(c, colors, x, y, w, h) {
  const frame = roundBox(x - 10, y - 10, w + 20, h + 20, 10);
  c.fillStyle = colors.ink;
  c.fill(roundBox(x - 6, y - 6, w + 20, h + 20, 10));
  outlined(c, colors, colors.wood, frame);
  const glass = roundBox(x, y, w, h, 4);
  c.save();
  c.clip(glass);
  const sky = c.createLinearGradient(0, y, 0, y + h);
  sky.addColorStop(0, colors.skyHigh);
  sky.addColorStop(1, colors.sky);
  c.fillStyle = sky;
  c.fillRect(x, y, w, h);
  c.fillStyle = colors.roofs;
  for (let i = 0, rx = x - 10; rx < x + w; i++) {
    const rw = 34 + ((i * 37) % 40),
      rh = h * (0.16 + ((i * 53) % 30) / 100);
    c.fillRect(rx, y + h - rh, rw, rh);
    rx += rw + 6;
  }
  c.fillStyle = colors.cloud;
  if (colors === NIGHT)
    for (let i = 0; i < 7; i++)
      c.fillRect(x + ((i * 61) % w), y + 10 + ((i * 29) % (h * 0.45)), 2.5, 2.5);
  else
    for (const [cx, cy, s] of [
      [0.3, 0.25, 1],
      [0.72, 0.4, 0.8],
    ]) {
      c.beginPath();
      c.ellipse(x + w * cx, y + h * cy, 26 * s, 9 * s, 0, 0, Math.PI * 2);
      c.ellipse(x + w * cx + 14 * s, y + h * cy - 6 * s, 16 * s, 10 * s, 0, 0, Math.PI * 2);
      c.fill();
    }
  c.restore();
  c.lineWidth = 2.5;
  c.strokeStyle = colors.ink;
  c.stroke(glass);
  c.lineWidth = 5;
  c.strokeStyle = colors.wood;
  c.beginPath();
  c.moveTo(x + w / 2, y);
  c.lineTo(x + w / 2, y + h);
  c.moveTo(x, y + h / 2);
  c.lineTo(x + w, y + h / 2);
  c.stroke();
}

function shelf(c, colors, x, y, w) {
  outlined(c, colors, colors.wood, roundBox(x, y, w, 9, 3));
  for (const bx of [x + 12, x + w - 22])
    outlined(c, colors, colors.woodDark, roundBox(bx, y + 9, 10, 16, 2), 2);
  let jx = x + 10,
    i = 0;
  while (jx < x + w - 34) {
    const jw = 22 + ((i * 7) % 12),
      jh = 30 + ((i * 11) % 18);
    if (i % 3 === 2) {
      outlined(c, colors, colors.sack, roundBox(jx, y - jh * 0.55, jw + 16, jh * 0.55, 5), 2);
      outlined(c, colors, colors.woodDark, roundBox(jx + 4, y - jh * 0.55 - 5, jw + 8, 6, 2), 2);
      jx += jw + 28;
    } else {
      outlined(c, colors, colors.jars[i % colors.jars.length], roundBox(jx, y - jh, jw, jh, 6), 2);
      outlined(c, colors, colors.woodDark, roundBox(jx - 2, y - jh - 6, jw + 4, 7, 2), 2);
      jx += jw + 12;
    }
    i++;
  }
}

function oven(c, colors, x, y, w, h) {
  c.fillStyle = colors.ink;
  c.fill(roundBox(x + 5, y + 5, w, h, [w / 2, w / 2, 8, 8]));
  const body = roundBox(x, y, w, h, [w / 2, w / 2, 8, 8]);
  outlined(c, colors, colors.brick, body);
  c.save();
  c.clip(body);
  c.fillStyle = colors.brickDark;
  for (let row = 0, by = y + w * 0.3; by < y + h; row++, by += 14)
    for (let bx = x + (row % 2) * 14; bx < x + w; bx += 28) c.fillRect(bx, by, 2, 14);
  for (let by = y + w * 0.3; by < y + h; by += 14) c.fillRect(x, by, w, 2);
  c.restore();
  const mouth = new Path2D(),
    mw = w * 0.56,
    mx = x + (w - mw) / 2,
    my = y + h - 10;
  mouth.moveTo(mx, my);
  mouth.lineTo(mx, my - mw * 0.35);
  mouth.arc(mx + mw / 2, my - mw * 0.35, mw / 2, Math.PI, 0);
  mouth.lineTo(mx + mw, my);
  mouth.closePath();
  const glow = c.createRadialGradient(mx + mw / 2, my, 4, mx + mw / 2, my, mw * 0.8);
  glow.addColorStop(0, colors.glow);
  glow.addColorStop(1, colors.brickDark);
  outlined(c, colors, glow, mouth);
}

function paintBakery(c, width, height, colors) {
  c.fillStyle = colors.wall;
  c.fillRect(0, 0, width, height);
  tiles(c, colors, height * 0.6, height, width, 36);
  outlined(c, colors, colors.wood, roundBox(-6, height * 0.6 - 6, width + 12, 10, 3));
  const portrait = height > width,
    windowWidth = portrait ? width * 0.5 : Math.min(width * 0.34, height * 0.44),
    windowHeight = windowWidth * (portrait ? 0.9 : 0.78);
  skyWindow(c, colors, width * 0.07, height * 0.12, windowWidth, windowHeight);
  const shelfX = portrait ? width * 0.62 : width * 0.62,
    shelfWidth = width - shelfX - width * 0.05;
  shelf(c, colors, shelfX, height * (portrait ? 0.2 : 0.25), shelfWidth);
  shelf(c, colors, shelfX, height * (portrait ? 0.32 : 0.44), shelfWidth);
  const ovenWidth = portrait ? width * 0.36 : Math.min(width * 0.24, 230);
  oven(c, colors, width * 0.5 - ovenWidth / 2, height * 0.5, ovenWidth, height * 0.4);
  c.globalAlpha = colors.veil;
  c.fillStyle = colors.base;
  c.fillRect(0, 0, width, height);
  c.globalAlpha = 1;
}

function paintKitchen(c, width, height, colors) {
  c.fillStyle = colors.wall;
  c.fillRect(0, 0, width, height);
  tiles(c, colors, height * 0.08, height, width, 44);
  outlined(c, colors, colors.woodDark, roundBox(-6, -10, width + 12, height * 0.08 + 10, 3));
  const portrait = height > width,
    windowWidth = portrait ? width * 0.6 : Math.min(width * 0.4, 380),
    windowHeight = windowWidth * 0.75;
  skyWindow(c, colors, (width - windowWidth) / 2, height * 0.16, windowWidth, windowHeight);
  const railY = height * (portrait ? 0.5 : 0.22),
    railX = portrait ? width * 0.08 : width * 0.06;
  outlined(c, colors, colors.woodDark, roundBox(railX, railY, width * 0.2, 7, 3), 2);
  for (let i = 0; i < 3; i++) {
    const hx = railX + 18 + i * width * 0.06;
    c.lineWidth = 2.5;
    c.strokeStyle = colors.ink;
    c.beginPath();
    c.moveTo(hx, railY + 6);
    c.lineTo(hx, railY + 52 + i * 8);
    c.stroke();
    c.beginPath();
    c.ellipse(hx, railY + 66 + i * 8, 13, 17, 0, 0, Math.PI * 2);
    c.fillStyle = colors.jars[i];
    c.fill();
    c.stroke();
  }
  c.globalAlpha = colors.veil;
  c.fillStyle = colors.base;
  c.fillRect(0, 0, width, height);
  c.globalAlpha = 1;
}

function paintSky(c, width, height, colors) {
  const sky = c.createLinearGradient(0, 0, 0, height);
  sky.addColorStop(0, colors.skyHigh);
  sky.addColorStop(1, colors.sky);
  c.fillStyle = sky;
  c.fillRect(0, 0, width, height);
  c.fillStyle = colors.cloud;
  for (let i = 0; i < 9; i++) {
    const x = (i * 211) % width,
      y = (i * 137) % (height * 0.9);
    if (colors === NIGHT) c.fillRect(x, y, 2.5, 2.5);
    else {
      c.beginPath();
      c.ellipse(x, y, 34, 10, 0, 0, Math.PI * 2);
      c.fill();
    }
  }
  c.globalAlpha = colors.veil;
  c.fillStyle = colors.base;
  c.fillRect(0, 0, width, height);
  c.globalAlpha = 1;
}

function paintFelt(c, width, height, colors, top) {
  c.fillStyle = colors.felt;
  c.fillRect(0, top, width, height - top);
  c.fillStyle = colors.feltMark;
  for (let row = 0, y = top + 18; y < height; row++, y += 28)
    for (let x = (row % 2) * 24 + 12; x < width; x += 48) {
      c.beginPath();
      c.moveTo(x, y - 5);
      c.lineTo(x + 5, y);
      c.lineTo(x, y + 5);
      c.lineTo(x - 5, y);
      c.fill();
    }
}

const PAINTERS = { bakery: paintBakery, kitchen: paintKitchen, sky: paintSky, felt: paintFelt };

export function drawScenery(name, y = 0) {
  const top = name === 'felt' ? Math.round(stageTop()) : 0,
    image = layer(name, PAINTERS[name], top);
  ctx.drawImage(image, 0, y, stage.width, stage.height);
}

export function drawRisingKitchen(rise) {
  const shift = Math.max(0, rise);
  drawScenery('kitchen', shift);
  if (shift <= 0) return;
  drawScenery('sky', shift - stage.height);
  if (shift > stage.height) {
    ctx.fillStyle = sceneColors().skyHigh;
    ctx.fillRect(0, 0, stage.width, shift - stage.height);
    ctx.globalAlpha = sceneColors().veil;
    ctx.fillStyle = sceneColors().base;
    ctx.fillRect(0, 0, stage.width, shift - stage.height);
    ctx.globalAlpha = 1;
  }
}
