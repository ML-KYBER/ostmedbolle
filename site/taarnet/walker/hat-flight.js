import * as THREE from '../../assets/three/three.module.min.js';
import { FIGURE } from './walker-atlas.js';
import { readHat } from './walker-figure.js';

const UNIT = 1 / 120;
const SCALE = 2;
const GRAVITY = 9;
const ORDER = 21;
const FLY_SECONDS = 1.5;
const LAND_SECONDS = 0.62;

const headOf = (frame, facing) => {
  const [mx, my, turn] = FIGURE.frames[frame].mount;
  return {
    x: (mx - FIGURE.cell / 2) * UNIT * facing,
    y: (FIGURE.feet[1] - my) * UNIT,
    turn: ((-turn * Math.PI) / 180) * facing,
  };
};

const loadImage = source =>
  new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = reject;
    image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(source)}`;
  });

const hatTexture = async id => {
  const piece = FIGURE.hats[id],
    response = await fetch(`./${FIGURE.file}`),
    text = await response.text(),
    image = await loadImage(
      text.replace(
        /<svg([^>]*?)\swidth="[^"]*"\sheight="[^"]*"/,
        `<svg$1 width="${FIGURE.width * SCALE}" height="${FIGURE.height * SCALE}"`,
      ),
    ),
    canvas = document.createElement('canvas');
  canvas.width = Math.ceil(piece.w * SCALE);
  canvas.height = Math.ceil(piece.h * SCALE);
  canvas
    .getContext('2d')
    .drawImage(
      image,
      piece.x * SCALE,
      piece.y * SCALE,
      piece.w * SCALE,
      piece.h * SCALE,
      0,
      0,
      canvas.width,
      canvas.height,
    );
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.generateMipmaps = false;
  texture.minFilter = THREE.LinearFilter;
  texture.premultiplyAlpha = true;
  return texture;
};

export const createHatFlight = async (stage, wake) => {
  const id = readHat();
  if (!id) return null;
  const piece = FIGURE.hats[id],
    texture = await hatTexture(id),
    geometry = new THREE.PlaneGeometry(piece.w * UNIT, piece.h * UNIT).translate(
      (piece.w / 2 - piece.ax) * UNIT,
      -(piece.h / 2 - piece.ay) * UNIT,
      0,
    ),
    material = new THREE.MeshBasicMaterial({
      map: texture,
      transparent: true,
      side: THREE.DoubleSide,
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
      premultipliedAlpha: true,
    }),
    mesh = new THREE.Mesh(geometry, material);
  mesh.renderOrder = ORDER;
  mesh.visible = false;
  stage.walkerAnchor.add(mesh);
  let frameId = 0;

  const run = (seconds, draw, finish) =>
    new Promise(resolve => {
      cancelAnimationFrame(frameId);
      const began = performance.now(),
        tick = now => {
          const t = Math.min(1, (now - began) / 1000 / seconds);
          draw(t, (now - began) / 1000);
          wake();
          if (t < 1) frameId = requestAnimationFrame(tick);
          else {
            finish?.();
            resolve();
          }
        };
      frameId = requestAnimationFrame(tick);
    });

  return {
    id,
    fly: (frame, facing) => {
      const from = headOf(frame, facing);
      mesh.visible = true;
      mesh.scale.x = facing;
      return run(
        FLY_SECONDS,
        (t, seconds) => {
          mesh.position.set(
            from.x - facing * 1.3 * seconds,
            from.y + 4.6 * seconds - 0.5 * GRAVITY * seconds * seconds,
            0,
          );
          mesh.rotation.z = from.turn + facing * 11 * seconds;
        },
        () => (mesh.visible = false),
      );
    },
    land: (frame, facing) => {
      const to = headOf(frame, facing);
      mesh.visible = true;
      mesh.scale.x = facing;
      return run(
        LAND_SECONDS,
        t => {
          const fall = t * t,
            bounce = t > 0.82 ? Math.sin(((t - 0.82) / 0.18) * Math.PI) * 0.05 : 0;
          mesh.position.set(to.x + facing * 0.9 * (1 - fall), to.y + 3.2 * (1 - fall) + bounce, 0);
          mesh.rotation.z = to.turn + facing * 9 * (1 - t) * (1 - t);
        },
        () => (mesh.visible = false),
      );
    },
    hide: () => {
      cancelAnimationFrame(frameId);
      mesh.visible = false;
    },
    dispose: () => {
      cancelAnimationFrame(frameId);
      stage.walkerAnchor.remove(mesh);
      geometry.dispose();
      material.dispose();
      texture.dispose();
    },
  };
};
