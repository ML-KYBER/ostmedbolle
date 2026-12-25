import * as THREE from '../../assets/three/three.module.min.js';
import { seededRandom } from '../../assets/js/core/random.js';
import { CHEESE_LOOK } from '../bun/cheese.js';
import { CHEESE_COLOURS, css, shade } from '../bun/colours.js';
import { smoothLine } from './prop-parts.js';

const PIXELS = { block: 96, slice: 128 };
const RIND = 0.09;

const dot = (pen, x, y, radius) => {
  pen.beginPath();
  pen.arc(x, y, radius, 0, Math.PI * 2);
  pen.fill();
};

const paintHoles = (pen, { tone, holes, left, cell, height, isFlipped }) => {
  const unit = height / 2;
  for (const [holeX, holeY, size] of holes) {
    const x = left + cell / 2 + holeX * (isFlipped ? -1 : 1) * Math.min(cell / 2, unit) * 0.9;
    const y = height / 2 + holeY * unit * 0.8;
    const radius = size * unit * 1.25;
    pen.fillStyle = css(shade(tone, 0.66));
    dot(pen, x - radius * 0.12, y - radius * 0.2, radius);
    pen.fillStyle = css(shade(tone, 0.82));
    dot(pen, x, y, radius * 0.92);
  }
};

const paintCracks = (pen, { tone, rim, width, height, random }) => {
  pen.strokeStyle = css(shade(tone, 0.55));
  pen.lineWidth = 1.5;
  for (let i = 0; i < 5; i++) {
    const x = rim + random() * (width - rim * 2);
    pen.beginPath();
    pen.moveTo(x, rim);
    pen.lineTo(x + (random() - 0.5) * 14, rim + (height - rim * 2) * (0.3 + random() * 0.5));
    pen.stroke();
  }
};

const paintTop = (pen, width, height, id, repeats) => {
  const { rind, holes, crystals, crumbly } = CHEESE_LOOK[id];
  const tone = CHEESE_COLOURS[id];
  const random = seededRandom(id.length * 977 + id.charCodeAt(0));
  const rim = height * RIND;
  const cell = (width - rim * 2) / repeats;
  pen.fillStyle = css(shade(tone, rind));
  pen.fillRect(0, 0, width, height);
  pen.fillStyle = css(tone);
  pen.fillRect(rim, rim, width - rim * 2, height - rim * 2);
  for (let k = 0; k < repeats; k++) {
    const left = rim + cell * k;
    paintHoles(pen, { tone, holes, left, cell, height, isFlipped: k % 2 === 1 });
    if (!crystals) continue;
    pen.fillStyle = 'rgb(255,249,238)';
    for (let i = 0; i < Math.round(14 * crystals); i++)
      dot(pen, left + random() * cell, rim + random() * (height - rim * 2), 1.1 + random() * 1.6);
  }
  if (crumbly) paintCracks(pen, { tone, rim, width, height, random });
};

const cheeseTexture = (id, pixels, repeats) => {
  const canvas = document.createElement('canvas');
  canvas.width = pixels * repeats;
  canvas.height = pixels;
  paintTop(canvas.getContext('2d'), canvas.width, canvas.height, id, repeats);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
};

const createPiece = (stage, id, geometry, texture) => {
  const side = stage.kit.toon(shade(CHEESE_COLOURS[id], CHEESE_LOOK[id].rind));
  const top = stage.kit.toon(null, { map: texture });
  const mesh = new THREE.Mesh(geometry, [side, side, top, side, side, side]);
  smoothLine(stage, mesh);
  return {
    mesh,
    dispose: () => {
      texture.dispose();
      mesh.traverse(item => item.geometry?.dispose());
      side.dispose();
      top.dispose();
    },
  };
};

export const createBlock = (stage, id, { length, height, depth }) => {
  const texture = cheeseTexture(id, PIXELS.block, Math.max(1, Math.round(length / depth)));
  const geometry = new THREE.BoxGeometry(length, height, depth);
  geometry.translate(0, height / 2, 0);
  return createPiece(stage, id, geometry, texture);
};

export const createSlice = (stage, id, size, thickness) => {
  const texture = cheeseTexture(id, PIXELS.slice, 1);
  const geometry = new THREE.BoxGeometry(size, thickness, size);
  return createPiece(stage, id, geometry, texture);
};
