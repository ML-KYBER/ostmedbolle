import { drawingImage } from '../game/art.js';
import { FOG } from '../game/lines.js';

export const WIDTH = 1200;
export const HEIGHT = 900;
export const HERO_AT = { x: 48, y: 223, width: 140, height: 151 };

const INK = '#2b1d14';
const PAPER = '#fff9ee';
const VIEW = [0, 0, 600, 400];
const FRAME = { x: 40, y: 40, width: 1120, height: 747 };

const fontsReady = () => document.fonts.load('400 72px "Caveat Brush"').catch(() => {});

const heroParts = hat => {
  const { x, y } = HERO_AT,
    part = (id, dx, dy, width, height) => ({
      sheet: 'gade',
      id,
      at: [x + dx, y + dy, width, height],
    });
  return [
    part('ben', 38, 104.5, 33, 48),
    part('ben', 69, 104.5, 33, 48),
    part('bollenaut', 0, 0, 140, 150),
    ...(hat ? [part(`hat-${hat}`, 0, -70, 140, 220)] : []),
  ];
};

export const makePostcard = async hat => {
  await fontsReady();
  const canvas = document.createElement('canvas'),
    g = canvas.getContext('2d');
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  g.fillStyle = PAPER;
  g.fillRect(0, 0, WIDTH, HEIGHT);
  const { x, y, width, height } = FRAME;
  g.fillStyle = '#a8def8';
  g.fillRect(x, y, width, height);
  g.fillStyle = '#4aa4dc';
  g.fillRect(x, y + height * 0.66, width, height * 0.34);
  for (const parts of [[{ sheet: 'ting', id: 'postkort', at: VIEW }], heroParts(hat)]) {
    try {
      g.drawImage(await drawingImage(parts, VIEW, 2), x, y, width, height);
    } catch (error) {}
  }
  g.strokeStyle = INK;
  g.lineWidth = 8;
  g.strokeRect(x, y, width, height);
  g.font = '400 80px "Caveat Brush"';
  g.textAlign = 'center';
  g.fillStyle = INK;
  g.fillText(FOG.card, WIDTH / 2, 868);
  return canvas;
};
