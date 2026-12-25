import { formatScore } from '../bake/compare.js';

export const WIDTH = 1080;
export const HEIGHT = 1350;
export const LIFT = 250;

const INK = '#2b1d14';
const PAPER = '#fff9ee';
const CREAM = '#f9f3e8';
const CHEESE = '#ffb43f';
const ORANGE = '#e0501d';
const ADDRESS = 'ostmedbolle.dk/bag';
const TILES = [
  ['Bolle', 'bolle'],
  ['Smør', 'smor'],
  ['Ost', 'ost'],
  ['I alt', 'total'],
];

export const fontsReady = () =>
  Promise.all([
    document.fonts.load('400 120px "Caveat Brush"'),
    document.fonts.load('700 36px "DM Sans"'),
  ]).catch(() => {});

const tile = (g, x, y, w, h, tilt, fill) => {
  g.save();
  g.translate(x + w / 2, y + h / 2);
  g.rotate(tilt);
  g.fillStyle = INK;
  g.beginPath();
  g.roundRect(-w / 2 + 10, -h / 2 + 10, w, h, 34);
  g.fill();
  g.fillStyle = fill;
  g.beginPath();
  g.roundRect(-w / 2, -h / 2, w, h, 34);
  g.fill();
  g.lineWidth = 7;
  g.strokeStyle = INK;
  g.stroke();
  g.restore();
};

export const drawBase = (g, image) => {
  g.fillStyle = CREAM;
  g.fillRect(0, 0, WIDTH, HEIGHT);
  g.drawImage(image, 0, -LIFT, WIDTH, HEIGHT);
};

export const drawCard = (g, scores) => {
  const fade = g.createLinearGradient(0, 780, 0, 1080);
  fade.addColorStop(0, 'rgba(249,243,232,0)');
  fade.addColorStop(0.5, 'rgba(249,243,232,0.9)');
  fade.addColorStop(1, CREAM);
  g.fillStyle = fade;
  g.fillRect(0, 780, WIDTH, HEIGHT - 780);

  const gap = 26,
    side = 60,
    w = (WIDTH - side * 2 - gap * 3) / 4,
    y = 900,
    h = 235;
  TILES.forEach(([label, key], i) => {
    const x = side + i * (w + gap),
      total = key === 'total',
      tilt = ((i % 2 ? 1.6 : -1.6) * Math.PI) / 180;
    tile(g, x, y, w, h, tilt, total ? CHEESE : PAPER);
    g.save();
    g.translate(x + w / 2, y + h / 2);
    g.rotate(tilt);
    g.textAlign = 'center';
    g.fillStyle = INK;
    g.font = '700 38px "DM Sans"';
    g.fillText(label, 0, -56);
    g.font = '400 138px "Caveat Brush"';
    g.fillText(formatScore(scores[key]), 0, 58);
    g.restore();
  });

  g.textAlign = 'center';
  g.fillStyle = ORANGE;
  g.font = '400 104px "Caveat Brush"';
  g.fillText('Bollesimulatoren', WIDTH / 2, 1248);
  g.fillStyle = INK;
  g.font = '700 38px "DM Sans"';
  g.fillText(ADDRESS, WIDTH / 2, 1306);
};

export const toBlob = canvas =>
  new Promise((resolve, reject) =>
    canvas.toBlob(blob => (blob ? resolve(blob) : reject(new Error('picture'))), 'image/png'),
  );
