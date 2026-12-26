import { disco } from '../front/state.js';
import { INK, reducedMotion } from '../front/config.js';
import { clamp } from '../core/numbers.js';
import { DISCO_COLORS, DISCO_SECONDS, toRgba } from './settings.js';
import { hash } from './noise.js';

const FULL = Math.PI * 2;
const ROWS = 9;
const SILVER = ['#FFFFFF', '#ECE6FF', '#C3BAEE', '#9488CF', '#665AA3', '#463C7C'];
const ROSE = ['#FFFFFF', '#FFEBDD', '#F3BFCB', '#C68FC0', '#8C5F9F', '#5C3D78'];

const backOut = progress => 1 + 2.4 * (progress - 1) ** 3 + 1.4 * (progress - 1) ** 2;

export function placeBall(view, section, box) {
  const logo = document.querySelector('.logo').getBoundingClientRect();
  const chip = (section.querySelector('.by-chip') || section).getBoundingClientRect();
  const { width, height, walkerX } = view;
  if (width >= 700) {
    const room = (logo.left - box.left - 28 - walkerX) * 0.86;
    const radius = clamp(Math.min(height * 0.115, width * 0.085), 34, Math.max(34, room));
    view.ball = { x: walkerX, y: Math.max(radius * 1.5, height * 0.2), radius };
    return;
  }
  const edge = Math.max(logo.right, chip.width < width ? chip.right : 0) - box.left;
  const radius = clamp((width - edge - 14) / 2, 34, Math.min(width * 0.18, height * 0.11));
  view.ball = {
    x: width - radius - 8,
    y: Math.max(radius + 26, height * 0.235),
    radius,
  };
}

export function createBall(view, ctx) {
  const height = () => {
    const { y, radius } = view.ball;
    const away = -radius * 1.6;
    if (reducedMotion) return y;
    if (disco.t < 1.05) return away + (y - away) * backOut(clamp((disco.t - 0.2) / 0.8, 0, 1));
    const leaving = clamp((disco.t - DISCO_SECONDS + 0.75) / 0.6, 0, 1);
    return (
      y + radius * 0.18 * Math.sin(Math.PI * Math.min(1, leaving * 2.4)) - (y - away) * leaving ** 3
    );
  };

  const drawTiles = (radius, spin) => {
    const shades = view.night > 0.5 ? SILVER : ROSE;
    const bar = reducedMotion ? 0 : Math.floor(disco.beat / 4);
    const at = (lat, lon) => [radius * Math.cos(lat) * Math.sin(lon), -radius * Math.sin(lat)];
    for (let row = 0; row < ROWS; row++) {
      const low = -Math.PI / 2 + (Math.PI * row) / ROWS;
      const high = low + Math.PI / ROWS;
      const middle = (low + high) / 2;
      const count = Math.max(5, Math.round(20 * Math.cos(middle)));
      const half = Math.PI / count;
      for (let i = 0; i < count; i++) {
        const turn = (spin + (2 * i + 1) * half) % (2 * Math.PI);
        const lon = turn > Math.PI ? turn - 2 * Math.PI : turn;
        if (Math.abs(lon) >= Math.PI / 2 + half) continue;
        const from = Math.max(-Math.PI / 2, lon - half);
        const to = Math.min(Math.PI / 2, lon + half);
        const shade = hash(row, i);
        const lit =
          -0.5 * Math.cos(middle) * Math.sin(lon) +
          0.5 * Math.sin(middle) +
          0.62 * Math.cos(middle) * Math.cos(lon);
        const level = clamp(Math.round((0.98 - lit) * 4.2 + (shade - 0.5) * 1.8), 0, 5);
        ctx.fillStyle =
          shade > 0.8 ? toRgba(DISCO_COLORS[(i + row + bar) % DISCO_COLORS.length]) : shades[level];
        ctx.beginPath();
        ctx.moveTo(...at(high, from));
        ctx.lineTo(...at(high, to));
        ctx.lineTo(...at(low, to));
        ctx.lineTo(...at(low, from));
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
    }
  };

  const drawGlint = (x, y, size) => {
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const reach = i % 2 ? size * 0.24 : size;
      const angle = (i * Math.PI) / 4;
      ctx.lineTo(x + Math.cos(angle) * reach, y + Math.sin(angle) * reach);
    }
    ctx.closePath();
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.stroke();
  };

  const drawRope = (y, radius) => {
    ctx.lineWidth = 3.4;
    ctx.beginPath();
    ctx.moveTo(0, -y - 40);
    ctx.lineTo(0, -radius);
    ctx.stroke();
  };

  const drawShadowAndCap = radius => {
    ctx.fillStyle = INK;
    ctx.beginPath();
    ctx.arc(5, 6, radius, 0, FULL);
    ctx.fill();
    ctx.beginPath();
    ctx.roundRect(-radius * 0.2, -radius * 1.2, radius * 0.4, radius * 0.32, radius * 0.07);
    ctx.fillStyle = '#FFB43F';
    ctx.fill();
    ctx.stroke();
  };

  const drawMirrors = (radius, spin) => {
    ctx.save();
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, FULL);
    ctx.fillStyle = '#665AA3';
    ctx.fill();
    ctx.clip();
    ctx.lineWidth = 1.5;
    drawTiles(radius, spin);
    ctx.restore();
  };

  const drawOutline = radius => {
    ctx.lineWidth = 3.4;
    ctx.beginPath();
    for (let i = 0; i <= 48; i++) {
      const angle = (i / 48) * Math.PI * 2;
      const reach = radius + Math.sin(angle * 5 + 1) * 0.7 + Math.sin(angle * 3) * 0.6;
      ctx.lineTo(Math.cos(angle) * reach, Math.sin(angle) * reach);
    }
    ctx.closePath();
    ctx.stroke();
  };

  return {
    draw() {
      const { x, radius } = view.ball;
      const y = height();
      if (y < -radius * 1.5) return;
      ctx.save();
      if (reducedMotion) ctx.globalAlpha = view.pace.floorOut;
      ctx.translate(x, -20);
      ctx.rotate(reducedMotion ? 0 : Math.sin((Math.PI / 2) * disco.beat) * 0.022);
      ctx.translate(0, y + 20);
      ctx.strokeStyle = INK;
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      drawRope(y, radius);
      drawShadowAndCap(radius);
      drawMirrors(radius, reducedMotion ? 0.5 : disco.t * 0.9 + 0.3);
      drawOutline(radius);
      const twinkle = reducedMotion ? 1 : 0.75 + 0.25 * Math.cos(Math.PI * disco.beat);
      drawGlint(-radius * 0.5, -radius * 0.52, radius * 0.3 * twinkle);
      drawGlint(radius * 0.62, radius * 0.3, radius * 0.17 * (1.75 - twinkle));
      ctx.restore();
    },
  };
}
