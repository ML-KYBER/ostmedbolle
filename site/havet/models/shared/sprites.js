import { makeCanvas } from '../../../assets/js/core/pictures.js';
import { textureOf } from '../../../assets/js/core/textures.js';
import { THREE, cards, glows, isNight, tintCard } from './materials.js';

const HALO = 64;
let haloMap = null;

const softDisc = () => {
  if (haloMap) return haloMap;
  const data = new Uint8Array(HALO * HALO * 4).fill(255);
  for (let row = 0; row < HALO; row++)
    for (let column = 0; column < HALO; column++) {
      const away = Math.hypot(column + 0.5 - HALO / 2, row + 0.5 - HALO / 2) / (HALO / 2);
      const light =
        away < 0.35 ? 1 - (away / 0.35) * 0.58 : 0.42 * Math.max(0, 1 - (away - 0.35) / 0.65);
      data[(row * HALO + column) * 4 + 3] = 255 * light;
    }
  haloMap = new THREE.DataTexture(data, HALO, HALO);
  haloMap.magFilter = haloMap.minFilter = THREE.LinearFilter;
  haloMap.needsUpdate = true;
  return haloMap;
};

export const glow = (size, tone = '#ffca6b', strength = 0.75) => {
  const halo = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: softDisc(),
      color: tone,
      transparent: true,
      opacity: strength,
      depthWrite: false,
      fog: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  halo.scale.setScalar(size);
  halo.visible = isNight();
  glows.add(halo);
  return halo;
};

export const ray = (length, near, far) => {
  const shape = new THREE.BufferGeometry();
  const points = [];
  const tones = [];
  const order = [];
  const parts = 12;
  for (let i = 0; i <= parts; i++) {
    const at = i / parts;
    const half = near + (far - near) * at;
    for (const [edge, share] of [
      [-1, 0],
      [0, 1],
      [1, 0],
    ]) {
      points.push(length * at, half * edge, 0);
      tones.push(1, 0.85, 0.5, 0.5 * Math.pow(1 - at, 1.4) * share);
    }
    if (i < parts)
      for (const j of [0, 1])
        order.push(
          i * 3 + j,
          i * 3 + j + 3,
          i * 3 + j + 1,
          i * 3 + j + 1,
          i * 3 + j + 3,
          i * 3 + j + 4,
        );
  }
  shape.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  shape.setAttribute('color', new THREE.Float32BufferAttribute(tones, 4));
  shape.setIndex(order);
  return new THREE.Mesh(
    shape,
    new THREE.MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      fog: false,
    }),
  );
};

/** A flat picture that stands. `night` is its tint in the dark. */
export const card = (image, width, height, { lift = 0, night } = {}) => {
  const [canvas, pen] = makeCanvas(image.width, image.height);
  pen.drawImage(image, 0, 0, canvas.width, canvas.height);
  const texture = textureOf(canvas);
  texture.anisotropy = 4;
  const geometry = new THREE.PlaneGeometry(width, height);
  geometry.translate(0, height / 2 + lift, 0);
  const mesh = new THREE.Mesh(
    geometry,
    new THREE.MeshBasicMaterial({
      map: texture,
      transparent: true,
      alphaTest: 0.04,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );
  mesh.userData.night = night;
  tintCard(mesh);
  cards.add(mesh);
  return mesh;
};

/** Takes a card away for good. */
export const discard = mesh => {
  cards.delete(mesh);
  mesh.geometry.dispose();
  mesh.material.map.dispose();
  mesh.material.dispose();
  mesh.removeFromParent();
};
