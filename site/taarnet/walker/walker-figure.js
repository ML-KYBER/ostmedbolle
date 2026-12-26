import * as THREE from '../../assets/three/three.module.min.js';
import { makeCanvas } from '../../assets/js/core/pictures.js';
import { textureOf } from '../../assets/js/core/textures.js';
import { storage } from '../../assets/js/core/storage.js';
import { imageOf } from './figure-image.js';
import { FIGURE } from './walker-atlas.js';

const HAT_IDS = [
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
  const id = storage.get('bmo-hat');
  const mine = ['bmo-hatte', 'bmo-hatte-hav'].flatMap(key => {
    const list = storage.read(key);
    return Array.isArray(list) ? list : [];
  });
  return HAT_IDS.includes(id) && mine.includes(id) ? id : null;
};

/** The drawing as it is, without the smaller copies that make a turning model calm. */
export const figureTexture = canvas => {
  const texture = textureOf(canvas);
  texture.generateMipmaps = false;
  texture.minFilter = THREE.LinearFilter;
  texture.premultiplyAlpha = true;
  return texture;
};

export const createFigure = (anchor, camera, canvasEl) => {
  const { cell, region, feet, frames, hats } = FIGURE;
  const holder = new THREE.Group();
  const geometry = new THREE.PlaneGeometry(cell * UNIT, region * UNIT);
  const material = new THREE.MeshBasicMaterial({
    transparent: true,
    side: THREE.DoubleSide,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
    premultipliedAlpha: true,
  });
  const mesh = new THREE.Mesh(geometry, material);
  let text = '';
  let image = null;
  let canvas = null;
  let texture = null;
  let scale = 0;
  let requested = 0;
  let bakes = 0;
  let hat = null;
  let current = 'staa';

  mesh.position.set(0, (region / 2 - (region - feet[1])) * UNIT, 0);
  mesh.renderOrder = ORDER;
  holder.add(mesh);
  anchor.add(holder);

  const wanted = () => {
    const a = new THREE.Vector3(0, 0, anchor.position.z).project(camera);
    const b = new THREE.Vector3(1, 0, anchor.position.z).project(camera);
    const cssPixels = Math.abs(b.x - a.x) * 0.5 * (canvasEl.clientWidth || innerWidth);
    const pixels = Math.min(devicePixelRatio || 1, 3) * cssPixels * UNIT;
    return Math.min(MAX_SCALE, MAX_WIDTH / FIGURE.width, Math.max(0.8, pixels * 1.05));
  };

  const paintHat = (ctx, at, name) => {
    const piece = hats[hat];
    const [mx, my, turn] = frames[name].mount;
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
    const mine = ++bakes;
    const width = Math.ceil(FIGURE.width * next);
    const height = Math.ceil(FIGURE.height * next);
    const loaded = await imageOf(text, width, height);
    if (mine !== bakes) return;
    scale = next;
    image = loaded;
    [canvas] = makeCanvas(width, height);
    texture?.dispose();
    texture = figureTexture(canvas);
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
    mesh,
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
      const frame = frames[name];
      const k = pixels / region;
      const [out, pen] = makeCanvas(Math.round(cell * k), pixels);
      if (canvas)
        pen.drawImage(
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
  };
};
