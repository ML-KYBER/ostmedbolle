import * as THREE from '../../three/three.module.min.js';
import { makeCanvas } from './pictures.js';

const TURN = 6.283;

/** A canvas as a texture, in the colours it was painted with. */
export const textureOf = canvas => {
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
};

/** A round spot that fades to nothing. */
export const softSpot = (ctx, x, y, radius, color) => {
  const gradient = ctx.createRadialGradient(x, y, 0, x, y, radius);
  gradient.addColorStop(0, color);
  gradient.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
};

const cloudAt = (lat, lon, { phases, stormAt }) => {
  const value =
    lat * 11 +
    0.42 * Math.sin(lon * 2 + phases[0] + lat * 9) * Math.sin(lat * 21 + phases[1]) +
    0.14 * Math.sin(lon * 7 + lat * 46 + phases[2]) +
    0.05 * Math.sin(lon * 23 + lat * 90 + phases[3]);
  const x = (lon - stormAt) / 0.42;
  const y = (lat - 0.63) / 0.045;
  const away = x * x + y * y;
  if (away >= 1) return value;
  return value + (1 - away) * 1.6 * Math.sin(Math.atan2(y, x) * 2 + away * 5);
};

const colorAt = (palette, index) =>
  palette[((index % palette.length) + palette.length) % palette.length];

/** Belts of clouds with one storm in them. `grain` is how strong the fine lines are, and how many. */
export const planetTexture = ({ width, height, palette, weather, grain: [strength, lines] }) => {
  const [canvas, ctx] = makeCanvas(width, height);
  const image = ctx.createImageData(width, height);
  for (let y = 0; y < height; y++) {
    const lat = y / height;
    for (let x = 0; x < width; x++) {
      const lon = (x / width) * TURN;
      const value = cloudAt(lat, lon, weather);
      const belt = Math.floor(value);
      const fraction = value - belt;
      const blend = fraction * fraction * (3 - 2 * fraction);
      const from = colorAt(palette, belt);
      const to = colorAt(palette, belt + 1);
      const light = 1 + strength * Math.sin(lat * lines + lon * 3 + weather.phases[4]);
      const offset = (y * width + x) * 4;
      for (let k = 0; k < 3; k++)
        image.data[offset + k] = Math.min(255, (from[k] + (to[k] - from[k]) * blend) * light);
      image.data[offset + 3] = 255;
    }
  }
  ctx.putImageData(image, 0, 0);
  const texture = textureOf(canvas);
  texture.anisotropy = 4;
  return texture;
};

/** The same `random` gives the same clouds. Without `stormAt` the storm may stand anywhere. */
export const weatherFrom = (random, stormAt) => ({
  phases: Array.from({ length: 5 }, () => random() * TURN),
  stormAt: stormAt ?? random() * TURN,
});
