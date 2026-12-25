import * as THREE from '../../assets/three/three.module.min.js';
import { FIGURE } from './walker-atlas.js';

export const HAT_IDS = [
  'fest',
  'bager',
  'nisse',
  'viking',
  'ost',
  'krone',
  'sydvest',
  'dykker',
  'kaptajn',
  'maage',
];
const HEIGHT = 1;
const DESIGN_HEIGHT = 120;
const UNIT = HEIGHT / DESIGN_HEIGHT;
const MAX_SCALE = 3;
const MAX_WIDTH = 4096;
const ORDER = 20;

export const readHat = () => {
  try {
    const id = localStorage.getItem('bmo-hat'),
      mine = ['bmo-hatte', 'bmo-hatte-hav'].flatMap(key => {
        const list = JSON.parse(localStorage.getItem(key));
        return Array.isArray(list) ? list : [];
      });
    return HAT_IDS.includes(id) && mine.includes(id) ? id : null;
  } catch (error) {
    return null;
  }
};

const loadImage = source =>
  new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = reject;
    image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(source)}`;
  });

export const createFigure = (anchor, camera, canvasEl) => {
  const { cell, region, feet, frames, hats } = FIGURE,
    holder = new THREE.Group(),
    geometry = new THREE.PlaneGeometry(cell * UNIT, region * UNIT),
    material = new THREE.MeshBasicMaterial({
      transparent: true,
      side: THREE.DoubleSide,
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
      premultipliedAlpha: true,
    }),
    mesh = new THREE.Mesh(geometry, material);
  let text = '',
    image = null,
    canvas = null,
    texture = null,
    scale = 0,
    requested = 0,
    bakes = 0,
    hat = null,
    current = 'staa',
    disposed = false;

  mesh.position.set(0, (region / 2 - (region - feet[1])) * UNIT, 0);
  mesh.renderOrder = ORDER;
  holder.add(mesh);
  anchor.add(holder);

  const wanted = () => {
    const a = new THREE.Vector3(0, 0, anchor.position.z).project(camera),
      b = new THREE.Vector3(1, 0, anchor.position.z).project(camera),
      cssPixels = Math.abs(b.x - a.x) * 0.5 * (canvasEl.clientWidth || innerWidth),
      pixels = Math.min(devicePixelRatio || 1, 3) * cssPixels * UNIT;
    return Math.min(MAX_SCALE, MAX_WIDTH / FIGURE.width, Math.max(0.8, pixels * 1.05));
  };

  const paintHat = (ctx, at, name) => {
    const piece = hats[hat],
      [mx, my, turn] = frames[name].mount;
    ctx.save();
    ctx.translate(at.x + mx * scale, at.y + my * scale);
    ctx.rotate((turn * Math.PI) / 180);
    ctx.drawImage(
      image,
      piece.x * scale,
      piece.y * scale,
      piece.w * scale,
      piece.h * scale,
      -piece.ax * scale,
      -piece.ay * scale,
      piece.w * scale,
      piece.h * scale,
    );
    ctx.restore();
  };

  const paint = () => {
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    if (hat && hats[hat])
      for (const name of Object.keys(frames))
        paintHat(ctx, { x: frames[name].x * scale, y: frames[name].y * scale }, name);
    texture.needsUpdate = true;
  };

  const show = name => {
    const frame = frames[name];
    if (!frame || !texture) return;
    current = name;
    texture.repeat.set(cell / FIGURE.width, region / FIGURE.height);
    texture.offset.set(frame.x / FIGURE.width, 1 - (frame.y + region) / FIGURE.height);
  };

  const bake = async () => {
    const next = wanted();
    if (!text || (texture && Math.abs(next - requested) / requested < 0.25)) return;
    requested = next;
    const mine = ++bakes,
      width = Math.ceil(FIGURE.width * next),
      height = Math.ceil(FIGURE.height * next),
      loaded = await loadImage(
        text.replace(
          /<svg([^>]*?)\swidth="[^"]*"\sheight="[^"]*"/,
          `<svg$1 width="${width}" height="${height}"`,
        ),
      );
    if (disposed || mine !== bakes) return;
    scale = next;
    image = loaded;
    canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    texture?.dispose();
    texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.generateMipmaps = false;
    texture.minFilter = THREE.LinearFilter;
    texture.premultiplyAlpha = true;
    material.map = texture;
    material.needsUpdate = true;
    paint();
    show(current);
  };

  const ready = fetch(`./${FIGURE.file}`)
    .then(response => (response.ok ? response.text() : Promise.reject(new Error(FIGURE.file))))
    .then(source => {
      text = source;
      return bake();
    });

  return {
    ready,
    holder,
    mesh,
    unit: UNIT,
    get frame() {
      return current;
    },
    show,
    rebake: () => (text ? bake() : ready),
    setHat: id => {
      hat = HAT_IDS.includes(id) ? id : null;
      if (texture) {
        paint();
        show(current);
      }
    },
    place: ({ dx = 0, dy = 0, sx = 1, sy = 1, tilt = 0, turn = 1, opacity = 1, pivot = null }) => {
      const [px, py] = pivot || [0, 0];
      holder.position.set(
        dx + px - (px * Math.cos(tilt) - py * Math.sin(tilt)),
        dy + py - (px * Math.sin(tilt) + py * Math.cos(tilt)),
        0,
      );
      holder.rotation.z = tilt;
      holder.scale.set(sx, sy, 1);
      mesh.scale.x = turn || 0.001;
      material.opacity = opacity;
    },
    picture: (name = 'staa', pixels = 512) => {
      const frame = frames[name],
        out = document.createElement('canvas'),
        k = pixels / region;
      out.width = Math.round(cell * k);
      out.height = pixels;
      if (canvas)
        out
          .getContext('2d')
          .drawImage(
            canvas,
            frame.x * scale,
            frame.y * scale,
            cell * scale,
            region * scale,
            0,
            0,
            out.width,
            out.height,
          );
      return out;
    },
    dispose: () => {
      disposed = true;
      anchor.remove(holder);
      geometry.dispose();
      material.dispose();
      texture?.dispose();
    },
  };
};
