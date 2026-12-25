import { SCORE_LABELS, formatScore } from '../bake/compare.js';

export const WIDTH = 1080;
export const HEIGHT = 1350;
const LIFT = 250;

const INK = '#2b1d14';
const PAPER = '#fff9ee';
const CREAM = '#f9f3e8';
const CHEESE = '#ffb43f';
const ORANGE = '#e0501d';
const ADDRESS = 'ostmedbolle.dk/bag';
const TILE = { side: 60, gap: 26, top: 900, height: 235, tilt: (1.6 * Math.PI) / 180 };
const FADE_FROM = 780;

export const fontsReady = () =>
  Promise.all([
    document.fonts.load('400 120px "Caveat Brush"'),
    document.fonts.load('700 36px "DM Sans"'),
  ]).catch(() => {});

const roundedTile = (pen, width, height, shift, fill) => {
  pen.fillStyle = fill;
  pen.beginPath();
  pen.roundRect(shift - width / 2, shift - height / 2, width, height, 34);
  pen.fill();
};

const drawTile = (pen, { label, score, fill, width }) => {
  roundedTile(pen, width, TILE.height, 10, INK);
  roundedTile(pen, width, TILE.height, 0, fill);
  pen.lineWidth = 7;
  pen.strokeStyle = INK;
  pen.stroke();
  pen.textAlign = 'center';
  pen.fillStyle = INK;
  pen.font = '700 38px "DM Sans"';
  pen.fillText(label, 0, -56);
  pen.font = '400 138px "Caveat Brush"';
  pen.fillText(score, 0, 58);
};

const drawTiles = (pen, scores) => {
  const { side, gap, top, height, tilt } = TILE;
  const count = SCORE_LABELS.length;
  const width = (WIDTH - side * 2 - gap * (count - 1)) / count;
  SCORE_LABELS.forEach(([label, key], i) => {
    pen.save();
    pen.translate(side + i * (width + gap) + width / 2, top + height / 2);
    pen.rotate(i % 2 ? tilt : -tilt);
    const fill = key === 'total' ? CHEESE : PAPER;
    drawTile(pen, { label, score: formatScore(scores[key]), fill, width });
    pen.restore();
  });
};

export const drawBase = (pen, image) => {
  pen.fillStyle = CREAM;
  pen.fillRect(0, 0, WIDTH, HEIGHT);
  pen.drawImage(image, 0, -LIFT, WIDTH, HEIGHT);
};

export const drawCard = (pen, scores) => {
  const fade = pen.createLinearGradient(0, FADE_FROM, 0, 1080);
  fade.addColorStop(0, 'rgba(249,243,232,0)');
  fade.addColorStop(0.5, 'rgba(249,243,232,0.9)');
  fade.addColorStop(1, CREAM);
  pen.fillStyle = fade;
  pen.fillRect(0, FADE_FROM, WIDTH, HEIGHT - FADE_FROM);

  drawTiles(pen, scores);

  pen.textAlign = 'center';
  pen.fillStyle = ORANGE;
  pen.font = '400 104px "Caveat Brush"';
  pen.fillText('Bollesimulatoren', WIDTH / 2, 1248);
  pen.fillStyle = INK;
  pen.font = '700 38px "DM Sans"';
  pen.fillText(ADDRESS, WIDTH / 2, 1306);
};

export const toBlob = canvas =>
  new Promise((resolve, reject) =>
    canvas.toBlob(blob => (blob ? resolve(blob) : reject(new Error('picture'))), 'image/png'),
  );
