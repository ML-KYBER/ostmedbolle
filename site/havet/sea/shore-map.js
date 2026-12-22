import * as THREE from '../../assets/three/three.module.min.js';
import { SEA } from '../game/places.js';

const SIZE = 512;
const MARGIN = 60;
export const REACH = 40;

const BOX = {
  x: SEA.west - MARGIN,
  z: SEA.north - MARGIN,
  width: SEA.east - SEA.west + MARGIN * 2,
  depth: SEA.south - SEA.north + MARGIN * 2,
};

const clamp = (value, low, high) => Math.min(high, Math.max(low, value));

export const createShoreMap = places => {
  const field = new Float32Array(SIZE * SIZE).fill(REACH),
    stepX = BOX.width / SIZE,
    stepZ = BOX.depth / SIZE;

  for (const { x, z, turn, shape, reach } of places) {
    const far = reach + REACH,
      left = clamp(Math.floor((x - far - BOX.x) / stepX), 0, SIZE - 1),
      right = clamp(Math.ceil((x + far - BOX.x) / stepX), 0, SIZE - 1),
      top = clamp(Math.floor((z - far - BOX.z) / stepZ), 0, SIZE - 1),
      bottom = clamp(Math.ceil((z + far - BOX.z) / stepZ), 0, SIZE - 1),
      cos = Math.cos(turn),
      sin = Math.sin(turn);
    for (let row = top; row <= bottom; row++)
      for (let column = left; column <= right; column++) {
        const dx = BOX.x + (column + 0.5) * stepX - x,
          dz = BOX.z + (row + 0.5) * stepZ - z,
          inX = dx * cos - dz * sin,
          inZ = dx * sin + dz * cos,
          away = Math.hypot(inX, inZ) - shape(Math.atan2(inZ, inX)),
          spot = row * SIZE + column;
        if (away < field[spot]) field[spot] = away;
      }
  }

  const half = new Uint16Array(field.length);
  for (let i = 0; i < field.length; i++) half[i] = THREE.DataUtils.toHalfFloat(field[i]);
  const texture = new THREE.DataTexture(
    half,
    SIZE,
    SIZE,
    THREE.RedFormat,
    THREE.HalfFloatType,
    THREE.UVMapping,
    THREE.ClampToEdgeWrapping,
    THREE.ClampToEdgeWrapping,
    THREE.LinearFilter,
    THREE.LinearFilter,
  );
  texture.needsUpdate = true;

  const at = (x, z) => {
    const column = clamp((x - BOX.x) / stepX - 0.5, 0, SIZE - 1.001),
      row = clamp((z - BOX.z) / stepZ - 0.5, 0, SIZE - 1.001),
      c = Math.floor(column),
      r = Math.floor(row),
      fc = column - c,
      fr = row - r,
      i = r * SIZE + c;
    return (
      (field[i] * (1 - fc) + field[i + 1] * fc) * (1 - fr) +
      (field[i + SIZE] * (1 - fc) + field[i + SIZE + 1] * fc) * fr
    );
  };

  return { texture, at, box: new THREE.Vector4(BOX.x, BOX.z, BOX.width, BOX.depth) };
};
