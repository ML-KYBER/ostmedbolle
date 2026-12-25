import { secondsText } from '../ride/ride-record.js';

const WIDTH = 1080;
const HEIGHT = 1350;
const INK = '#2b1d14';
const PAPER = '#fff9ee';
const CHEESE = '#ffb43f';
const FIGURE_PIXELS = 640;

const fontsReady = () =>
  Promise.all([
    document.fonts.load('400 120px "Caveat Brush"'),
    document.fonts.load('700 36px "DM Sans"'),
  ]).catch(() => {});

const sticker = (g, x, y, w, h, tilt, fill) => {
  g.save();
  g.translate(x + w / 2, y + h / 2);
  g.rotate(tilt);
  g.fillStyle = INK;
  g.beginPath();
  g.roundRect(-w / 2 + 14, -h / 2 + 14, w, h, 44);
  g.fill();
  g.fillStyle = fill;
  g.beginPath();
  g.roundRect(-w / 2, -h / 2, w, h, 44);
  g.fill();
  g.lineWidth = 8;
  g.strokeStyle = INK;
  g.stroke();
  g.restore();
};

const centred = (g, text, x, y) => {
  g.textAlign = 'center';
  g.fillText(text, x, y);
};

export const makeSharePicture = async ({ stage, walker, seconds, night }) => {
  await fontsReady();
  const shot = stage.capture(WIDTH, HEIGHT, stage.top),
    canvas = document.createElement('canvas'),
    g = canvas.getContext('2d');
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  g.drawImage(shot, 0, 0);

  const fade = g.createLinearGradient(0, HEIGHT * 0.55, 0, HEIGHT);
  fade.addColorStop(0, night ? 'rgba(23,34,71,0)' : 'rgba(249,243,232,0)');
  fade.addColorStop(0.7, night ? 'rgba(23,34,71,0.94)' : 'rgba(249,243,232,0.94)');
  g.fillStyle = fade;
  g.fillRect(0, HEIGHT * 0.55, WIDTH, HEIGHT * 0.45);

  g.fillStyle = night ? PAPER : INK;
  g.font = '400 132px "Caveat Brush"';
  g.textAlign = 'left';
  g.lineJoin = 'round';
  g.lineWidth = 16;
  g.strokeStyle = night ? '#172247' : PAPER;
  g.strokeText('Bolletårnet', 60, 150);
  g.fillText('Bolletårnet', 60, 150);

  const figure = walker.figure.picture('jubel', FIGURE_PIXELS);
  g.drawImage(figure, 40, HEIGHT - FIGURE_PIXELS - 70);

  sticker(g, 470, 880, 540, 330, (-3 * Math.PI) / 180, CHEESE);
  g.save();
  g.translate(740, 1045);
  g.rotate((-3 * Math.PI) / 180);
  g.fillStyle = INK;
  g.font = '700 40px "DM Sans"';
  centred(g, 'Jeg trillede ned på', 0, -80);
  g.font = '400 190px "Caveat Brush"';
  centred(g, `${secondsText(seconds)} s`, 0, 70);
  g.font = '700 34px "DM Sans"';
  centred(g, 'ostmedbolle.dk/taarnet', 0, 135);
  g.restore();

  return new Promise((resolve, reject) =>
    canvas.toBlob(blob => (blob ? resolve(blob) : reject(new Error('picture'))), 'image/png'),
  );
};
