import * as THREE from '../../assets/three/three.module.min.js';
import { CHEESE_COLOURS, shade } from '../bun-colours.js';
import { CHEESE_LOOK } from '../bun-layers.js';
import { seededRandom } from '../bun-shape.js';
import { smoothLine } from './prop-parts.js';

const css = rgb => `rgb(${rgb.map(v => Math.round(Math.min(255, Math.max(0, v)))).join(',')})`;

const paintTop = (pen, width, height, id, repeats) => {
  const spec = CHEESE_LOOK[id],
    tone = CHEESE_COLOURS[id],
    unit = height / 2,
    random = seededRandom(id.length * 977 + id.charCodeAt(0));
  pen.fillStyle = css(shade(tone, spec.rind));
  pen.fillRect(0, 0, width, height);
  const rim = height * 0.09;
  pen.fillStyle = css(tone);
  pen.fillRect(rim, rim, width - rim * 2, height - rim * 2);
  const cell = (width - rim * 2) / repeats;
  for (let k = 0; k < repeats; k++) {
    const left = rim + cell * k,
      flip = k % 2 ? -1 : 1;
    for (const [hx, hy, hr] of spec.holes) {
      const x = left + cell / 2 + hx * flip * Math.min(cell / 2, unit) * 0.9,
        y = height / 2 + hy * unit * 0.8,
        r = hr * unit * 1.25;
      pen.fillStyle = css(shade(tone, 0.66));
      pen.beginPath();
      pen.arc(x - r * 0.12, y - r * 0.2, r, 0, Math.PI * 2);
      pen.fill();
      pen.fillStyle = css(shade(tone, 0.82));
      pen.beginPath();
      pen.arc(x, y, r * 0.92, 0, Math.PI * 2);
      pen.fill();
    }
    if (spec.crystals) {
      pen.fillStyle = 'rgb(255,249,238)';
      const count = Math.round(14 * spec.crystals);
      for (let i = 0; i < count; i++) {
        pen.beginPath();
        pen.arc(
          left + random() * cell,
          rim + random() * (height - rim * 2),
          1.1 + random() * 1.6,
          0,
          Math.PI * 2,
        );
        pen.fill();
      }
    }
  }
  if (spec.crumbly) {
    pen.strokeStyle = css(shade(tone, 0.55));
    pen.lineWidth = 1.5;
    for (let i = 0; i < 5; i++) {
      pen.beginPath();
      const x = rim + random() * (width - rim * 2);
      pen.moveTo(x, rim);
      pen.lineTo(x + (random() - 0.5) * 14, rim + (height - rim * 2) * (0.3 + random() * 0.5));
      pen.stroke();
    }
  }
};

export const cheeseTexture = (id, width, height, repeats = 1) => {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  paintTop(canvas.getContext('2d'), width, height, id, repeats);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
};

export const createBlock = (stage, id, width, height, depth) => {
  const repeats = Math.max(1, Math.round(width / depth)),
    texture = cheeseTexture(id, 96 * repeats, 96, repeats),
    side = stage.kit.toon(shade(CHEESE_COLOURS[id], CHEESE_LOOK[id].rind)),
    top = stage.kit.toon(null, { map: texture }),
    geometry = new THREE.BoxGeometry(width, height, depth),
    mesh = new THREE.Mesh(geometry, [side, side, top, side, side, side]);
  geometry.translate(0, height / 2, 0);
  smoothLine(stage, mesh);
  mesh.name = `cheese-${id}`;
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

export const createSliceMesh = (stage, id, width, depth, thickness) => {
  const texture = cheeseTexture(id, 128, 128, 1),
    side = stage.kit.toon(shade(CHEESE_COLOURS[id], CHEESE_LOOK[id].rind)),
    top = stage.kit.toon(null, { map: texture }),
    geometry = new THREE.BoxGeometry(width, thickness, depth),
    mesh = new THREE.Mesh(geometry, [side, side, top, side, side, side]);
  smoothLine(stage, mesh);
  mesh.name = 'cheese-slice';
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
