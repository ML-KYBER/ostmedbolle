import { wornHat } from '../../assets/js/kiosk/hats.js';
import { drawnParams } from '../describe.js';
import { HEIGHT, WIDTH, drawBase, drawCard, fontsReady, toBlob } from './share-card.js';
import { PICTURE } from '../stage/set-plan.js';

const SVG_BUN_AT = { x: -270, y: 676, width: 240 };
const VIEW = { x: -40, y: -60, width: 380, height: 360 };
const FLOOR_SHARE = (220 - VIEW.y) / VIEW.height;

const loadImage = source =>
  new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('picture part'));
    image.src = source;
  });

const dataUrl = node => {
  const copy = node.cloneNode(true);
  copy.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  copy.querySelector('ellipse')?.remove();
  copy.querySelector('rect')?.remove();
  const lid = copy.lastElementChild;
  lid.setAttribute(
    'transform',
    lid
      .getAttribute('transform')
      .replace(
        /translate\(([\d.-]+) ([\d.-]+)\) rotate\([\d.-]+\)/,
        (_, x, y) => `translate(${Number(x) - 12} ${Number(y) + 34}) rotate(16)`,
      ),
  );
  copy.setAttribute('viewBox', `${VIEW.x} ${VIEW.y} ${VIEW.width} ${VIEW.height}`);
  copy.setAttribute('width', VIEW.width * 2);
  copy.setAttribute('height', VIEW.height * 2);
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(new XMLSerializer().serializeToString(copy))}`;
};

const drawnScene = async (bake, made) => {
  const [{ createSet }, { createPeople }, { createSvgBun }] = await Promise.all([
    import('../stage/set.js'),
    import('../stage/people.js'),
    import('../bun/svg.js'),
  ]);
  const host = document.createElement('div');
  const set = createSet(host);
  createPeople(host).apprentice(wornHat(), 'hold');
  set.dawn(1);
  const [behind, before] = await set.raster(PICTURE.frame, WIDTH, HEIGHT);
  const holder = document.createElement('div');
  const bun = createSvgBun(holder);
  bun.update(drawnParams(bake, made));
  const art = await loadImage(dataUrl(holder.firstElementChild));
  set.dispose();
  const scale = WIDTH / PICTURE.frame.width,
    width = SVG_BUN_AT.width * scale,
    x = (SVG_BUN_AT.x - PICTURE.frame.x) * scale - width / 2,
    height = (width * VIEW.height) / VIEW.width,
    y = (SVG_BUN_AT.y - PICTURE.frame.y) * scale - height * FLOOR_SHARE;
  const sheet = document.createElement('canvas');
  sheet.width = WIDTH;
  sheet.height = HEIGHT;
  const pen = sheet.getContext('2d');
  pen.drawImage(behind, 0, 0, WIDTH, HEIGHT);
  pen.drawImage(art, x, y, width, height);
  pen.drawImage(before, 0, 0, WIDTH, HEIGHT);
  return sheet;
};

export const makeSharePicture = async ({ stage, bake, scores }) => {
  await fontsReady();
  const canvas = document.createElement('canvas');
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const g = canvas.getContext('2d');
  const base = stage ? await stage.picture() : await drawnScene(bake, 'topped');
  drawBase(g, base);
  drawCard(g, scores);
  return toBlob(canvas);
};
