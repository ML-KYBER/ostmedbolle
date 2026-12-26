import { INK } from '../front/config.js';
import { ctx } from '../front/dom.js';
import { boardColors } from './colors.js';

export function drawStar(x, y, size) {
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const radius = i % 2 ? size * 0.35 : size;
    const angle = (i * Math.PI) / 4;
    ctx.lineTo(x + Math.cos(angle) * radius, y + Math.sin(angle) * radius);
  }
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
}

const drawOval = (x, y, radiusX, radiusY, color) => {
  ctx.beginPath();
  ctx.ellipse(x, y, radiusX, radiusY, 0, 0, Math.PI * 2);
  ctx.fillStyle = color;
  ctx.fill();
};

export function drawDish(x, rimY, topY, width) {
  const height = width * 0.2;
  drawOval(x, rimY, width / 2, height / 2, '#E3D6BD');
  ctx.stroke();
  drawOval(x, topY, width / 2, height / 2, '#FFF9EE');
  ctx.stroke();
  drawOval(x, topY, width * 0.32, height * 0.28, '#EFE5D2');
}

export function drawPlate(x, y, width, bump, lineWidth) {
  const squash = 1 + bump * 0.06;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(squash, 1 / squash);
  ctx.lineWidth = lineWidth;
  ctx.strokeStyle = INK;
  drawDish(0, width * 0.2 * 0.2, 0, width);
  ctx.restore();
}

const outline = (x, y, width, height, corner) => {
  ctx.beginPath();
  ctx.roundRect(x, y, width, height, corner);
};

export function drawBoard(x, y, width, height, corner, pattern) {
  const colors = boardColors();
  ctx.fillStyle = colors.shadow;
  outline(x + 5, y + 5, width, height, corner);
  ctx.fill();
  ctx.fillStyle = colors.board;
  outline(x, y, width, height, corner);
  ctx.fill();
  ctx.save();
  ctx.clip();
  pattern(x, y, width, height);
  ctx.restore();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = colors.line;
  outline(x, y, width, height, corner);
  ctx.stroke();
}
