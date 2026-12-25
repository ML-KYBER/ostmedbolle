import { FIGURE } from '../../taarnet/walker/walker-atlas.js';

const SOURCE = new URL(`../../taarnet/${FIGURE.file}`, import.meta.url);
const { cell, region, feet, frames, hats } = FIGURE;

const MIDDLE = 62;

const loadImage = source =>
  new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = reject;
    image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(source)}`;
  });

const bakeSheet = (image, scale, hat) => {
  const sheet = document.createElement('canvas'),
    piece = hats[hat];
  sheet.width = Math.ceil(FIGURE.width * scale);
  sheet.height = Math.ceil(FIGURE.height * scale);
  const ctx = sheet.getContext('2d');
  ctx.drawImage(image, 0, 0, sheet.width, sheet.height);
  if (!piece) return sheet;
  ctx.scale(scale, scale);
  for (const { x, y, mount } of Object.values(frames)) {
    ctx.save();
    ctx.translate(x + mount[0], y + mount[1]);
    ctx.rotate((mount[2] * Math.PI) / 180);
    ctx.drawImage(
      image,
      piece.x * scale,
      piece.y * scale,
      piece.w * scale,
      piece.h * scale,
      -piece.ax,
      -piece.ay,
      piece.w,
      piece.h,
    );
    ctx.restore();
  }
  return sheet;
};

export const createWalker = async (hat, scale) => {
  const text = await fetch(SOURCE).then(response => {
      if (!response.ok) throw new Error(FIGURE.file);
      return response.text();
    }),
    image = await loadImage(
      text.replace(
        /<svg([^>]*?)\swidth="[^"]*"\sheight="[^"]*"/,
        `<svg$1 width="${Math.ceil(FIGURE.width * scale)}" height="${Math.ceil(FIGURE.height * scale)}"`,
      ),
    ),
    sheet = bakeSheet(image, scale, hat);

  return {
    draw: (
      ctx,
      name,
      x,
      y,
      { size = 0.7, flip = false, turn = 0, sx = 1, sy = 1, roll = 0 } = {},
    ) => {
      const frame = frames[name] ?? frames.staa;
      ctx.save();
      ctx.translate(x, y);
      if (turn) ctx.rotate(turn);
      ctx.scale(size * sx * (flip ? -1 : 1), size * sy);
      if (roll) {
        ctx.translate(0, -MIDDLE);
        ctx.rotate(roll);
        ctx.translate(0, MIDDLE);
      }
      ctx.drawImage(
        sheet,
        frame.x * scale,
        frame.y * scale,
        cell * scale,
        region * scale,
        -feet[0],
        -feet[1],
        cell,
        region,
      );
      ctx.restore();
    },
  };
};

export const walkFrame = distance => `gaa-${1 + (((Math.floor(distance / 13) % 6) + 6) % 6)}`;
