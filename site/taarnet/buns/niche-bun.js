import * as THREE from '../../assets/three/three.module.min.js';
import { BUTTER_COLOUR, CHEESE_COLOURS, MELTED_COLOUR, skinColour } from '../../bag/bun/colours.js';
import { MARKS } from './bun-marks.js';
import { bunShapes } from './bun-shapes.js';
import { linearOf, linearOfBytes } from '../scene/tones.js';
import { BRIGHT_STEPS, flatMaterial, inkMaterial, toonMaterial } from '../scene/toon-kit.js';
import { NICHE } from '../scene/measures.js';

const CRUSTS = [0.7, 0.85, 1].map(amount => linearOfBytes(skinColour(amount, 'hvede')));
const BUTTER = linearOfBytes(BUTTER_COLOUR);
const CLOTH = linearOf('#c3c8d2');
const CHEESE_PALETTE = [
  CHEESE_COLOURS.lagret,
  CHEESE_COLOURS.mild,
  CHEESE_COLOURS.ekstra,
  CHEESE_COLOURS.gammel,
  MELTED_COLOUR,
  CHEESE_COLOURS.vegansk,
].map(linearOfBytes);

const EARLIER = { radius: 0.1, at: [-0.19, -0.1] };
const TAG_AT = [0.2, 0, 0.12];
const BUTTER_FROM = 0.5;
const BEST = { crust: 1, mark: 1 };

export const bunMeasures = sculpture => {
  const radius = 0.168 + 0.027 * sculpture.height;
  const base = radius * (0.36 + 0.06 * sculpture.height);
  const butter = sculpture.butter > BUTTER_FROM ? 0.008 + 0.012 * sculpture.butter : 0;
  const cheese = 0.02 + 0.022 * sculpture.cheese;
  const top = radius * (0.5 + 0.4 * sculpture.height);
  return { radius, base, butter, cheese, top, total: base + butter + cheese + top };
};

export const bunParts = (sculpture, { backed = true } = {}) => {
  const { radius, base, butter, cheese, top, total } = bunMeasures(sculpture);
  const seed = sculpture.seed ?? 0;
  const crust = CRUSTS[sculpture.best ? BEST.crust : (seed >> 2) % CRUSTS.length];
  const mark = MARKS[sculpture.best ? BEST.mark : seed % MARKS.length];
  const round = height => [radius, height, radius];
  const parts = [];
  if (backed)
    parts.push({
      shape: 'shade',
      at: [0.075, total * 0.5 - 0.01, -NICHE.bunOut + 0.022],
      size: [radius * 1.04, total * 0.52, 1],
    });
  if (sculpture.earlier != null) {
    const low = EARLIER.radius * 0.4;
    const high = EARLIER.radius * (0.5 + 0.4 * sculpture.earlier);
    const [x, z] = EARLIER.at;
    const size = height => [EARLIER.radius, height, EARLIER.radius];
    parts.push(
      { shape: 'base', hull: 'baseHull', colour: crust, at: [x, 0, z], size: size(low) },
      { shape: 'top', hull: 'topHull', colour: crust, at: [x, low, z], size: size(high) },
    );
  }
  parts.push({ shape: 'base', hull: 'baseHull', colour: crust, at: [0, 0, 0], size: round(base) });
  if (butter)
    parts.push({ shape: 'butter', colour: BUTTER, at: [0, base, 0], size: round(butter) });
  parts.push(
    {
      shape: sculpture.holes ? 'holed' : 'cheese',
      hull: 'cheeseHull',
      colour: CHEESE_PALETTE[sculpture.kind] ?? CHEESE_PALETTE[0],
      at: [0, base + butter, 0],
      size: round(cheese),
    },
    {
      shape: 'top',
      hull: 'topHull',
      colour: crust,
      at: [0, base + butter + cheese, 0],
      size: round(top),
    },
  );
  if (sculpture.cloth)
    parts.push({
      shape: 'cloth',
      hull: 'cloth',
      colour: CLOTH,
      at: [0, 0, 0],
      size: round(total + 0.015),
    });
  else parts.push({ shape: mark, at: [0, base + butter + cheese, 0], size: round(top) });
  if (sculpture.tag && !sculpture.best) parts.push({ shape: 'tag', at: TAG_AT, size: [1, 1, 1] });
  return parts;
};

const KIND_OF_SHAPE = { tag: 'flat', butter: 'bright', cheese: 'bright', holed: 'bright' };

const collector = () => ({ position: [], normal: [], color: [], index: [] });

const append = (target, geometry, { at, size }, colour) => {
  const position = geometry.attributes.position;
  const normal = geometry.attributes.normal;
  const own = geometry.attributes.color;
  const first = target.position.length / 3;
  for (let i = 0; i < position.count; i++) {
    const nx = normal.getX(i) / size[0];
    const ny = normal.getY(i) / size[1];
    const nz = normal.getZ(i) / size[2];
    const length = Math.hypot(nx, ny, nz) || 1;
    target.position.push(
      position.getX(i) * size[0] + at[0],
      position.getY(i) * size[1] + at[1],
      position.getZ(i) * size[2] + at[2],
    );
    target.normal.push(nx / length, ny / length, nz / length);
    target.color.push(
      own.getX(i) * (colour?.[0] ?? 1),
      own.getY(i) * (colour?.[1] ?? 1),
      own.getZ(i) * (colour?.[2] ?? 1),
    );
  }
  for (let i = 0; i < geometry.index.count; i++) target.index.push(first + geometry.index.getX(i));
};

const finish = target => {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(target.position, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(target.normal, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(target.color, 3));
  geometry.setIndex(target.index);
  return geometry;
};

let materials = null;

const bunMaterials = () =>
  (materials ??= {
    lit: toonMaterial({ vertexColors: true }),
    bright: toonMaterial({ vertexColors: true, steps: BRIGHT_STEPS }),
    flat: flatMaterial(),
    ink: inkMaterial(),
  });

export const nicheBun = sculpture => {
  const shapes = bunShapes();
  const kinds = { hull: collector(), lit: collector(), bright: collector(), flat: collector() };
  const group = new THREE.Group();
  const paints = bunMaterials();
  for (const part of bunParts(sculpture, { backed: false })) {
    append(kinds[KIND_OF_SHAPE[part.shape] ?? 'lit'], shapes[part.shape], part, part.colour);
    if (part.hull) append(kinds.hull, shapes[part.hull], part);
  }
  for (const [kind, target] of Object.entries(kinds))
    if (target.index.length)
      group.add(new THREE.Mesh(finish(target), kind === 'hull' ? paints.ink : paints[kind]));
  group.name = 'bolle';
  return group;
};
