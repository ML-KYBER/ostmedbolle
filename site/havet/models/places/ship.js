import { THREE } from '../kit.js';

const LEVELS = [0, 0.12, 0.2, 0.5, 0.8, 1];
const sheerAt = (u, sheer) => sheer * Math.pow(Math.abs(2 * u - 1), 2.2);

const beamAt = (share, beam) =>
  (beam / 2) * Math.pow(1 - Math.pow(Math.abs(2 * share - 1), share > 0.5 ? 2.4 : 4), 0.7) + 0.05;

const planks = ({ length, beam, depth, sheer, rake, rows, levels, inset }) => {
  const position = [];
  const lows = [...levels, ...levels.slice(0, -1).reverse()];
  const keel = levels.length - 1;
  for (let i = 0; i <= rows; i++) {
    const share = i / rows;
    const ends = Math.pow(Math.abs(2 * share - 1), 2);
    const top = sheerAt(share, sheer);
    lows.forEach((low, j) => {
      const side = Math.sign(keel - j);
      position.push(
        (share - 0.5) * length * inset + (share > 0.5 ? 1 : -0.35) * rake * (1 - low) * ends,
        top - depth * low * inset,
        side * Math.pow(1 - Math.pow(low, 2.6), 0.42) * beamAt(share, beam) * inset,
      );
    });
  }
  return position;
};

const skin = (rows, columns, { hole, inside }) => {
  const index = [];
  for (let i = 0; i < rows; i++)
    for (let j = 0; j < columns; j++) {
      if (hole?.(i, j)) continue;
      const a = i * (columns + 1) + j;
      const b = (i + 1) * (columns + 1) + j;
      if (inside) index.push(a, b, a + 1, b, b + 1, a + 1);
      else index.push(a, a + 1, b, b, a + 1, b + 1);
    }
  return index;
};

const addGunwales = (position, index, rows, columns) => {
  for (let i = 0; i <= rows; i++) {
    const next = position.length / 3;
    for (const j of [0, columns]) {
      const from = (i * (columns + 1) + j) * 3;
      position.push(...position.slice(from, from + 3));
    }
    if (i < rows) index.push(next, next + 2, next + 1, next + 1, next + 2, next + 3);
  }
};

export const hull = ({
  length,
  beam,
  depth,
  sheer = 0.6,
  rake = 1.4,
  rows = 20,
  levels = LEVELS,
  hole = null,
  inside = false,
  inset = 1,
}) => {
  const columns = 2 * levels.length - 2;
  const position = planks({ length, beam, depth, sheer, rake, rows, levels, inset });
  const index = skin(rows, columns, { hole, inside });
  if (!inside) addGunwales(position, index, rows, columns);
  const body = new THREE.BufferGeometry();
  body.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  body.setIndex(index);
  body.computeVertexNormals();
  return body;
};

export const hullTones =
  ({ length, depth, sheer = 0.6, levels = LEVELS }, tones, deck) =>
  (x, y, z, nx, ny) => {
    if (ny > 0.8) return deck;
    const low = (sheerAt(Math.min(1, Math.max(0, x / length + 0.5)), sheer) - y) / depth;
    let level = 0;
    while (level < tones.length - 1 && low > levels[level + 1]) level++;
    return tones[level];
  };
