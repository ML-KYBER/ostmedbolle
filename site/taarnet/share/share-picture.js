import { secondsText } from '../ride/ride-record.js';

const WIDTH = 1080;
const HEIGHT = 1350;
const INK = '#2b1d14';
const PAPER = '#fff9ee';
const CHEESE = '#ffb43f';
const FIGURE_PIXELS = 640;
const STICKER = { x: 470, y: 880, width: 540, height: 330, tilt: (-3 * Math.PI) / 180 };

const fontsReady = () =>
  Promise.all([
    document.fonts.load('400 120px "Caveat Brush"'),
    document.fonts.load('700 36px "DM Sans"'),
  ]).catch(() => {});

const PALETTES = {
  day: { clear: 'rgba(249,243,232,0)', veil: 'rgba(249,243,232,0.94)', text: INK, edge: PAPER },
  night: { clear: 'rgba(23,34,71,0)', veil: 'rgba(23,34,71,0.94)', text: PAPER, edge: '#172247' },
};

const drawVeil = (g, { clear, veil }) => {
  const fade = g.createLinearGradient(0, HEIGHT * 0.55, 0, HEIGHT);
  fade.addColorStop(0, clear);
  fade.addColorStop(0.7, veil);
  g.fillStyle = fade;
  g.fillRect(0, HEIGHT * 0.55, WIDTH, HEIGHT * 0.45);
};

const drawTitle = (g, { text, edge }) => {
  g.fillStyle = text;
  g.font = '400 132px "Caveat Brush"';
  g.textAlign = 'left';
  g.lineJoin = 'round';
  g.lineWidth = 16;
  g.strokeStyle = edge;
  g.strokeText('Bolletårnet', 60, 150);
  g.fillText('Bolletårnet', 60, 150);
};

const drawSticker = g => {
  const { x, y, width, height, tilt } = STICKER;
  const plate = shift => {
    g.beginPath();
    g.roundRect(-width / 2 + shift, -height / 2 + shift, width, height, 44);
    g.fill();
  };
  g.save();
  g.translate(x + width / 2, y + height / 2);
  g.rotate(tilt);
  g.fillStyle = INK;
  plate(14);
  g.fillStyle = CHEESE;
  plate(0);
  g.lineWidth = 8;
  g.strokeStyle = INK;
  g.stroke();
  g.restore();
};

const drawTime = (g, seconds) => {
  g.save();
  g.translate(STICKER.x + STICKER.width / 2, STICKER.y + STICKER.height / 2);
  g.rotate(STICKER.tilt);
  g.fillStyle = INK;
  g.textAlign = 'center';
  g.font = '700 40px "DM Sans"';
  g.fillText('Jeg trillede ned på', 0, -80);
  g.font = '400 190px "Caveat Brush"';
  g.fillText(`${secondsText(seconds)} s`, 0, 70);
  g.font = '700 34px "DM Sans"';
  g.fillText('ostmedbolle.dk/taarnet', 0, 135);
  g.restore();
};

export const makeSharePicture = async ({ stage, walker, seconds, night }) => {
  await fontsReady();
  const palette = night ? PALETTES.night : PALETTES.day;
  const tower = stage.capture(WIDTH, HEIGHT);
  const canvas = document.createElement('canvas');
  const g = canvas.getContext('2d');
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  g.drawImage(tower, 0, 0);
  drawVeil(g, palette);
  drawTitle(g, palette);
  g.drawImage(walker.figure.picture('jubel', FIGURE_PIXELS), 40, HEIGHT - FIGURE_PIXELS - 70);
  drawSticker(g);
  drawTime(g, seconds);
  return new Promise((resolve, reject) =>
    canvas.toBlob(blob => (blob ? resolve(blob) : reject(new Error('picture'))), 'image/png'),
  );
};
