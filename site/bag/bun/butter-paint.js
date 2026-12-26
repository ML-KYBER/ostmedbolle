import * as THREE from '../../assets/three/three.module.min.js';
import { textureOf } from '../../assets/js/core/textures.js';
import { createStrokes } from './butter-strokes.js';
import { BUTTER_COLOUR, MELTED_COLOUR, mixRgb } from './colours.js';

const MIN_STEP = 0.012;
const SAME_SPOT = 1e-6;
const THICK_AT = 3;
const LIFT = 0.006;

const distance = (from, to) => Math.hypot(to[0] - from[0], to[1] - from[1]);

const toneFor = (stroke, soak) => {
  const base =
    stroke >= THICK_AT
      ? mixRgb(BUTTER_COLOUR, [255, 196, 48], 0.35)
      : mixRgb(BUTTER_COLOUR, [255, 200, 60], stroke === 2 ? 0.45 : 0.3);
  return mixRgb(base, MELTED_COLOUR, soak * 0.7);
};

export const createButterPaint = kit => {
  const canvas = createStrokes();
  const texture = textureOf(canvas.canvas);
  const geometry = new THREE.CircleGeometry(1, 48);
  geometry.rotateX(-Math.PI / 2);
  const mesh = new THREE.Mesh(geometry, kit.toon(null, { map: texture, alphaTest: 0.5 }));
  mesh.name = 'butter-paint';
  mesh.visible = false;
  kit.track(geometry, texture);

  const paths = [];
  let strokes = 0;
  let length = 0;
  let soak = 0;
  let isLive = false;
  let tone = BUTTER_COLOUR;

  const extend = (from, to) => {
    const last = paths.at(-1);
    if (!last || distance(from, last.at(-1)) > SAME_SPOT) paths.push([from]);
    const points = paths.at(-1);
    if (distance(points.at(-1), to) >= MIN_STEP || points.length < 2) points.push(to);
    else points[points.length - 1] = to;
  };

  const suits = butterId =>
    (butterId === 'tyndt' && strokes < THICK_AT) || (butterId === 'tykt' && strokes >= THICK_AT);

  return {
    mesh,
    paintY: LIFT,
    thickAt: THICK_AT,
    get strokes() {
      return strokes;
    },
    get live() {
      return isLive;
    },
    get length() {
      return length;
    },
    set soak(value) {
      soak = value;
    },
    owns: butterId => isLive || (strokes > 0 && suits(butterId)),
    begin: () => {
      canvas.keep();
      isLive = true;
      length = 0;
      paths.length = 0;
      tone = toneFor(strokes + 1, soak);
    },
    segment: (from, to) => {
      extend(from, to);
      canvas.draw(paths, tone, soak > 0.5);
      length += distance(from, to);
      texture.needsUpdate = true;
    },
    keep: total => {
      isLive = false;
      strokes = total;
    },
    undo: () => {
      isLive = false;
      canvas.restore();
      texture.needsUpdate = true;
    },
    clear: () => {
      paths.length = 0;
      strokes = 0;
      isLive = false;
      length = 0;
      canvas.wipe();
      texture.needsUpdate = true;
    },
  };
};
