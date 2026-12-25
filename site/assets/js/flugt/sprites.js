import { ATLAS } from './atlas.js';
import { camera } from './camera.js';

const MAX_UNIT = 200;
const SIZES = { sheet: [1994, 990], back: [3218, 1762] };
const NEAR_TOP = 1206;

const REGIONS = {
  sheet: { file: 'sheet', x: 0, y: 0, w: SIZES.sheet[0], h: SIZES.sheet[1], half: false },
  far: { file: 'back', x: 0, y: 0, w: SIZES.back[0], h: NEAR_TOP, half: true },
  near: {
    file: 'back',
    x: 0,
    y: NEAR_TOP,
    w: SIZES.back[0],
    h: SIZES.back[1] - NEAR_TOP,
    half: false,
  },
};

const canvases = {
  sheet: document.createElement('canvas'),
  far: document.createElement('canvas'),
  near: document.createElement('canvas'),
};

const texts = {};
let fetching = null;
let token = 0;

export const frames = {};
export const baked = { unit: 0, ready: false, pixels: 0 };

const regionOf = frame => {
  if (frame.file === 'sheet') return 'sheet';
  return frame.y >= NEAR_TOP ? 'near' : 'far';
};

for (const [name, frame] of Object.entries(ATLAS.frames))
  frames[name] = {
    sheet: canvases[regionOf(frame)],
    region: regionOf(frame),
    x: 0,
    y: 0,
    w: 0,
    h: 0,
    wU: frame.w / ATLAS.unit,
    hU: frame.h / ATLAS.unit,
    axU: frame.ax / ATLAS.unit,
    ayU: frame.ay / ATLAS.unit,
  };

const fetchTexts = () =>
  (fetching ||= Promise.all(
    Object.entries(ATLAS.files).map(([file, url]) =>
      fetch(url)
        .then(response => (response.ok ? response.text() : Promise.reject(new Error(url))))
        .then(text => {
          texts[file] = text;
        }),
    ),
  ).catch(error => {
    fetching = null;
    throw error;
  }));

const sized = (text, region, scale) => {
  const width = Math.ceil(region.w * scale);
  const height = Math.ceil(region.h * scale);
  return text.replace(
    /<svg([^>]*?)\swidth="[^"]*"\sheight="[^"]*"\sviewBox="[^"]*"/,
    `<svg$1 width="${width}" height="${height}" viewBox="${region.x} ${region.y} ${region.w} ${region.h}" preserveAspectRatio="none"`,
  );
};

const loadImage = source =>
  new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = reject;
    image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(source)}`;
  });

function place(regionName, scale) {
  const region = REGIONS[regionName];
  for (const [name, frame] of Object.entries(ATLAS.frames)) {
    const target = frames[name];
    if (target.region !== regionName) continue;
    target.x = (frame.x - region.x) * scale;
    target.y = (frame.y - region.y) * scale;
    target.w = frame.w * scale;
    target.h = frame.h * scale;
  }
}

export function bakeSheets(unitPixels) {
  const unit = Math.min(MAX_UNIT, Math.max(8, Math.round(unitPixels)));
  if (unit === baked.unit && baked.ready) return Promise.resolve();
  const mine = ++token;
  const scale = unit / ATLAS.unit;
  return fetchTexts()
    .then(() =>
      Promise.all(
        Object.entries(REGIONS).map(([name, region]) => {
          const regionScale = region.half ? scale / 2 : scale;
          return loadImage(sized(texts[region.file], region, regionScale)).then(image => ({
            name,
            image,
            regionScale,
          }));
        }),
      ),
    )
    .then(images => {
      if (mine !== token) return;
      let pixels = 0;
      for (const { name, image, regionScale } of images) {
        const region = REGIONS[name];
        const canvas = canvases[name];
        canvas.width = Math.ceil(region.w * regionScale);
        canvas.height = Math.ceil(region.h * regionScale);
        canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
        place(name, regionScale);
        pixels += canvas.width * canvas.height;
      }
      baked.unit = unit;
      baked.ready = true;
      baked.pixels = pixels;
    });
}

export function put(ctx, frame, x, y, scaleX = 1, scaleY = scaleX) {
  const { u } = camera;
  ctx.drawImage(
    frame.sheet,
    frame.x,
    frame.y,
    frame.w,
    frame.h,
    x - frame.axU * u * scaleX,
    y - frame.ayU * u * scaleY,
    frame.wU * u * scaleX,
    frame.hU * u * scaleY,
  );
}

export function putColumns(ctx, frame, from, width, x, y) {
  const ratio = frame.w / frame.wU;
  ctx.drawImage(
    frame.sheet,
    frame.x + from * ratio,
    frame.y,
    width * ratio,
    frame.hU * ratio,
    x,
    y,
    width * camera.u,
    frame.hU * camera.u,
  );
}

export function putRows(ctx, frame, from, height, x, y) {
  const ratio = frame.w / frame.wU;
  ctx.drawImage(
    frame.sheet,
    frame.x,
    frame.y + from * ratio,
    frame.wU * ratio,
    height * ratio,
    x,
    y,
    frame.wU * camera.u,
    height * camera.u,
  );
}
