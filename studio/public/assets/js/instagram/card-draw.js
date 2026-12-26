import { number } from '../core/format.js';

export const FORMATS = {
  opslag: { width: 1080, height: 1350, safe: 0 },
  story: { width: 1080, height: 1920, safe: 23 },
};

const INK = '#2b1d14';
const PAPER = '#fff9ee';
const CHEESE = '#ffb43f';
const ORANGE = '#ff632c';
const BODY = "'DM Sans', system-ui, sans-serif";
const DISPLAY = "'Caveat Brush', cursive";
const GLYPHS = 'ÆØÅæøåé0123456789,.';
const CHIP_TILT = [-3, 2];
const BAND_HEIGHT = 27.4;
const DISC = 20;
const LOGO_SIZE = 17;
const PILLS = 3;
const PILL_HEIGHT = 4.2 * 1.45 + 2.8 + 0.5;

let assets = null;

async function loadImage(src) {
  const image = new Image();
  image.src = src;
  await image.decode();
  return image;
}

export function loadCardAssets() {
  assets ??= Promise.all([
    document.fonts.load(`400 48px ${DISPLAY}`, GLYPHS),
    document.fonts.load(`700 48px ${BODY}`, GLYPHS),
    loadImage('/assets/art/bmo-logo.webp'),
    loadImage('/assets/art/bun-1.svg'),
  ]).then(
    ([, , logo, bun]) => ({ logo, bun }),
    error => {
      assets = null;
      throw error;
    },
  );
  return assets;
}

export function photoRect(photo, size, placement) {
  const scale = Math.max(size.width / photo.width, size.height / photo.height) * placement.zoom;
  const width = photo.width * scale;
  const height = photo.height * scale;
  const slackX = (width - size.width) / 2;
  const slackY = (height - size.height) / 2;
  return {
    x: (placement.x - 1) * slackX,
    y: (placement.y - 1) * slackY,
    width,
    height,
    slackX,
    slackY,
  };
}

function outline(ctx, x, y, w, h, radius = Math.min(w, h) / 2) {
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function fitted(ctx, text, maxWidth, size, minSize, font) {
  let current = size;
  ctx.font = font(current);
  while (current > minSize && ctx.measureText(text).width > maxWidth) {
    current -= size / 40;
    ctx.font = font(current);
  }
  if (ctx.measureText(text).width <= maxWidth) return text;
  let end = text.length;
  while (end > 1 && ctx.measureText(`${text.slice(0, end).trimEnd()}…`).width > maxWidth) end -= 1;
  return `${text.slice(0, end).trimEnd()}…`;
}

export function cardLayout(format) {
  const size = FORMATS[format];
  const u = size.width / 100;
  const bandTop = size.height - (size.safe + BAND_HEIGHT) * u;
  const pillsBottom = bandTop - 5.6 * u;
  return {
    u,
    bandTop,
    pillsBottom,
    pillsTop: pillsBottom - PILL_HEIGHT * u,
    logoBottom: (size.safe + 4 + LOGO_SIZE) * u,
  };
}

function background(ctx, size, photo, placement, bun, layout) {
  if (photo) {
    const rect = photoRect(photo, size, placement);
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(photo, rect.x, rect.y, rect.width, rect.height);
    return;
  }
  const gradient = ctx.createRadialGradient(
    size.width * 0.3,
    size.height * 0.15,
    0,
    size.width * 0.3,
    size.height * 0.15,
    size.width * 1.2,
  );
  gradient.addColorStop(0, '#ffe2a6');
  gradient.addColorStop(0.55, '#f6b65c');
  gradient.addColorStop(1, '#e98a3c');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, size.width, size.height);
  const { u } = layout;
  const top = layout.logoBottom + 2 * u;
  const bottom = layout.pillsTop - 4 * u;
  const ratio = bun.naturalHeight / bun.naturalWidth;
  const width = Math.min(74 * u, (bottom - top - 8 * u) / ratio);
  const height = width * ratio;
  ctx.save();
  ctx.translate(size.width / 2, (top + bottom) / 2);
  ctx.rotate((-5 * Math.PI) / 180);
  ctx.drawImage(bun, -width / 2, -height / 2, width, height);
  ctx.restore();
}

function drawLogo(ctx, image, u, top) {
  const diameter = LOGO_SIZE * u;
  ctx.save();
  ctx.beginPath();
  ctx.arc(4 * u + diameter / 2, top + diameter / 2, diameter / 2, 0, Math.PI * 2);
  ctx.clip();
  ctx.drawImage(image, 4 * u, top, diameter, diameter);
  ctx.restore();
}

function chip(ctx, item, u, x, y, height) {
  ctx.save();
  ctx.translate(x + item.width / 2, y + height / 2);
  ctx.rotate((CHIP_TILT[item.index % 2] * Math.PI) / 180);
  outline(ctx, -item.width / 2 + 0.8 * u, -height / 2 + 0.8 * u, item.width, height);
  ctx.fillStyle = INK;
  ctx.fill();
  outline(ctx, -item.width / 2, -height / 2, item.width, height);
  ctx.fillStyle = CHEESE;
  ctx.fill();
  ctx.lineWidth = 0.5 * u;
  ctx.strokeStyle = INK;
  ctx.stroke();
  ctx.fillStyle = INK;
  ctx.font = `700 ${4.2 * u}px ${BODY}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(item.label, 0, 0.2 * u);
  ctx.restore();
}

function chips(ctx, scores, layout) {
  const { u } = layout;
  ctx.font = `700 ${4.2 * u}px ${BODY}`;
  let x = 4 * u;
  scores.slice(0, PILLS).forEach((score, index) => {
    const label = `${score.label} ${number(score.value)}`;
    const item = { label, width: ctx.measureText(label).width + 6.1 * u, index };
    chip(ctx, item, u, x, layout.pillsTop, PILL_HEIGHT * u);
    x += item.width + 2 * u;
  });
}

function band(ctx, facts, size, u, top) {
  const height = BAND_HEIGHT * u;
  ctx.fillStyle = PAPER;
  ctx.fillRect(0, top, size.width, height);
  ctx.fillStyle = INK;
  ctx.fillRect(0, top, size.width, 0.6 * u);
  if (size.safe > 0) ctx.fillRect(0, top + height - 0.6 * u, size.width, 0.6 * u);
  const room = size.width - 10 * u - DISC * u - 3 * u;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = INK;
  const name = fitted(ctx, facts.name, room, 12 * u, 6 * u, px => `400 ${px}px ${DISPLAY}`);
  ctx.fillText(name, 5 * u, top + 4 * u + 10.2 * u);
  const town = fitted(ctx, facts.town, room, 4.4 * u, 3 * u, px => `700 ${px}px ${BODY}`);
  ctx.fillText(town, 5 * u, top + 4 * u + 12 * u + 4.7 * u);
  const cx = size.width - 5 * u - (DISC * u) / 2;
  const cy = top + height / 2;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate((-6 * Math.PI) / 180);
  ctx.beginPath();
  ctx.arc(0.9 * u, 0.9 * u, (DISC * u) / 2, 0, Math.PI * 2);
  ctx.fillStyle = INK;
  ctx.fill();
  ctx.beginPath();
  ctx.arc(0, 0, (DISC * u) / 2, 0, Math.PI * 2);
  ctx.fillStyle = ORANGE;
  ctx.fill();
  ctx.lineWidth = 0.6 * u;
  ctx.strokeStyle = INK;
  ctx.stroke();
  ctx.fillStyle = INK;
  ctx.font = `400 ${11 * u}px ${DISPLAY}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(number(facts.bmo, 1), 0, 3.6 * u);
  ctx.restore();
}

export function drawCard(canvas, { format, photo, placement, facts, assets: art }) {
  const size = FORMATS[format];
  if (canvas.width !== size.width || canvas.height !== size.height) {
    canvas.width = size.width;
    canvas.height = size.height;
  }
  const ctx = canvas.getContext('2d');
  const layout = cardLayout(format);
  ctx.clearRect(0, 0, size.width, size.height);
  background(ctx, size, photo, placement, art.bun, layout);
  drawLogo(ctx, art.logo, layout.u, 4 * layout.u + size.safe * layout.u);
  chips(ctx, facts.scores, layout);
  band(ctx, facts, size, layout.u, layout.bandTop);
}
