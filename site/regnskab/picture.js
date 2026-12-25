import { createElement } from './elements.js';
import { summaryRows } from './summary.js';

const WIDTH = 1080;
const HEIGHT = 1920;
const INK = '#2B1D14';
const PAPER = '#FFF9EE';
const ROW_HEIGHT = 140;
const COLUMN_WIDTH = 420;

const loadImage = source =>
  new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = reject;
    image.src = source;
  });

const loadParts = async () => {
  await Promise.all([
    document.fonts.load('400 120px "Caveat Brush"'),
    document.fonts.load('700 40px "DM Sans"'),
  ]);
  return Promise.all(
    ['../assets/bmo-logo.webp', '../assets/bun-1.svg', '../assets/bun-4.svg'].map(loadImage),
  );
};

const drawBun = (context, image, x, y, width, angle) => {
  context.save();
  context.translate(x, y);
  context.rotate(angle);
  context.drawImage(image, -width / 2, -width * 0.355, width, width * 0.71);
  context.restore();
};

const drawLogo = (context, logo) => {
  context.save();
  context.beginPath();
  context.arc(160, 200, 90, 0, Math.PI * 2);
  context.closePath();
  context.lineWidth = 8;
  context.strokeStyle = INK;
  context.stroke();
  context.clip();
  context.drawImage(logo, 70, 110, 180, 180);
  context.restore();
};

const drawTitle = (context, facts) => {
  context.fillStyle = INK;
  context.font = '400 190px "Caveat Brush"';
  context.save();
  context.translate(80, 520);
  context.rotate(-0.04);
  context.fillText('Bolle-', 0, 0);
  context.fillText('regnskabet', 0, 175);
  context.restore();
  context.font = '700 44px "DM Sans"';
  context.fillText(`${facts.firstYear} til ${facts.lastYear}`, 90, 790);
};

// Two narrow figures share a row.
const pairUp = rows => {
  const lines = [];
  for (const row of rows) {
    const last = lines.at(-1);
    if (!row[2] && last?.length === 1 && !last[0][2]) last.push(row);
    else lines.push([row]);
  }
  return lines;
};

const drawPaper = (context, [x, y, width, height]) => {
  context.fillStyle = INK;
  context.beginPath();
  context.roundRect(x + 18, y + 18, width, height, 48);
  context.fill();
  context.fillStyle = PAPER;
  context.beginPath();
  context.roundRect(x, y, width, height, 48);
  context.fill();
  context.lineWidth = 6;
  context.strokeStyle = INK;
  context.stroke();
};

const drawFigure = (context, [label, value], x, y, width) => {
  context.fillStyle = '#6B5A4C';
  context.font = '700 30px "DM Sans"';
  context.fillText(label.toUpperCase(), x, y);
  context.fillStyle = INK;
  context.font = '400 74px "Caveat Brush"';
  let fitted = value;
  while (context.measureText(fitted).width > width && fitted.length > 4)
    fitted = `${fitted.slice(0, -2)}…`;
  context.fillText(fitted, x, y + 72);
};

const drawCard = (context, lines) => {
  const card = [90, 880, 900, 84 + lines.length * ROW_HEIGHT];
  const [left, top, width] = card;
  drawPaper(context, card);
  let y = top + 96;
  for (const line of lines) {
    line.forEach((row, column) => {
      const room = line.length > 1 ? 380 : width - 112;
      drawFigure(context, row, left + 56 + column * COLUMN_WIDTH, y, room);
    });
    y += ROW_HEIGHT;
  }
};

const drawPicture = (facts, [logo, firstBun, secondBun]) => {
  const canvas = createElement('canvas');
  const context = canvas.getContext('2d');
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  context.fillStyle = '#FF632C';
  context.fillRect(0, 0, WIDTH, HEIGHT);
  drawBun(context, firstBun, 900, 190, 360, -0.2);
  drawBun(context, secondBun, 925, 1790, 300, -0.12);
  drawLogo(context, logo);
  drawTitle(context, facts);
  drawCard(context, pairUp(summaryRows(facts)));
  context.fillStyle = INK;
  context.font = '700 40px "DM Sans"';
  context.fillText('ostmedbolle.dk/regnskab', 90, 1800);
  return canvas;
};

export const makePicture = async facts => {
  const canvas = drawPicture(facts, await loadParts());
  return new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
};
