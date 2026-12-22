import * as THREE from '../assets/three/three.module.min.js';
import { BUTTER_COLOUR, MELTED_COLOUR, shade } from './bun-colours.js';

const SIZE = 256;
const BRUSH = 0.21;
const RIM = 0.026;
const MIN_STEP = 0.012;
const THICK_AT = 3;
const LIFT = 0.006;

const mix = (a, b, t) => a.map((value, i) => value + (b[i] - value) * t);
const css = (rgb, alpha = 1) =>
  `rgba(${rgb.map(value => Math.round(Math.min(255, Math.max(0, value)))).join(',')},${alpha})`;

export const createButterPaint = kit => {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = SIZE;
  const pen = canvas.getContext('2d');
  pen.beginPath();
  pen.arc(SIZE / 2, SIZE / 2, (SIZE / 2) * 0.985, 0, Math.PI * 2);
  pen.clip();
  const kept = document.createElement('canvas');
  kept.width = kept.height = SIZE;
  const keep = kept.getContext('2d');
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const geometry = new THREE.CircleGeometry(1, 48);
  geometry.rotateX(-Math.PI / 2);
  const material = kit.toon(null, { map: texture, alphaTest: 0.5 });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'butter-paint';
  mesh.visible = false;
  kit.track(geometry, texture);

  const state = { strokes: 0, live: false, length: 0, soak: 0, colour: BUTTER_COLOUR };

  const paths = [];

  const tone = () => {
    const count = state.strokes + 1,
      base =
        count >= THICK_AT
          ? mix(BUTTER_COLOUR, [255, 196, 48], 0.35)
          : mix(BUTTER_COLOUR, [255, 200, 60], count === 2 ? 0.45 : 0.3);
    return mix(base, MELTED_COLOUR, state.soak * 0.7);
  };

  const at = (u, w) => [(0.5 + u / 2) * SIZE, (0.5 + w / 2) * SIZE];

  const trace = (points, offset = 0) => {
    const dots = points.map(([u, w], i) => {
      const [x, y] = at(u, w),
        before = at(...points[Math.max(0, i - 1)]),
        after = at(...points[Math.min(points.length - 1, i + 1)]),
        run = Math.hypot(after[0] - before[0], after[1] - before[1]) || 1;
      return [
        x - ((after[1] - before[1]) / run) * offset,
        y + ((after[0] - before[0]) / run) * offset,
      ];
    });
    pen.beginPath();
    pen.moveTo(dots[0][0], dots[0][1]);
    if (dots.length === 1) pen.lineTo(dots[0][0] + 0.01, dots[0][1]);
    for (let i = 1; i < dots.length - 1; i++) {
      pen.quadraticCurveTo(
        dots[i][0],
        dots[i][1],
        (dots[i][0] + dots[i + 1][0]) / 2,
        (dots[i][1] + dots[i + 1][1]) / 2,
      );
    }
    if (dots.length > 1) pen.lineTo(dots[dots.length - 1][0], dots[dots.length - 1][1]);
  };

  const redraw = colour => {
    pen.globalCompositeOperation = 'copy';
    pen.drawImage(kept, 0, 0);
    pen.globalCompositeOperation = 'source-over';
    pen.lineCap = 'round';
    pen.lineJoin = 'round';
    const half = BRUSH * (SIZE / 2);
    for (const points of paths) {
      pen.strokeStyle = css(mix(colour, [190, 105, 20], 0.4));
      pen.lineWidth = half * 2 + RIM * SIZE;
      trace(points);
      pen.stroke();
    }
    for (const points of paths) {
      pen.strokeStyle = css(colour);
      pen.lineWidth = half * 2;
      trace(points);
      pen.stroke();
    }
    pen.globalCompositeOperation = 'source-atop';
    for (const points of paths) {
      pen.lineWidth = 1.6;
      pen.strokeStyle = css(shade(colour, 0.88), 0.6);
      for (const side of [-0.55, 0.45]) {
        trace(points, half * side);
        pen.stroke();
      }
      pen.lineWidth = 2.4;
      pen.strokeStyle = css([255, 250, 226], state.soak > 0.5 ? 0.7 : 0.55);
      trace(points, -half * 0.22);
      pen.stroke();
    }
    pen.globalCompositeOperation = 'source-over';
  };

  const touch = () => {
    texture.needsUpdate = true;
  };

  return {
    mesh,
    state,
    paintY: LIFT,
    get strokes() {
      return state.strokes;
    },
    get live() {
      return state.live;
    },
    get length() {
      return state.length;
    },
    set soak(value) {
      state.soak = value;
    },
    owns: butterId =>
      state.live ||
      (state.strokes > 0 &&
        ((butterId === 'tyndt' && state.strokes < THICK_AT) ||
          (butterId === 'tykt' && state.strokes >= THICK_AT))),
    begin: () => {
      keep.clearRect(0, 0, SIZE, SIZE);
      keep.drawImage(canvas, 0, 0);
      state.live = true;
      state.length = 0;
      paths.length = 0;
      state.colour = tone();
    },
    segment: (from, to) => {
      const gap = Math.hypot(to[0] - from[0], to[1] - from[1]),
        last = paths[paths.length - 1];
      if (
        !last ||
        Math.hypot(last[last.length - 1][0] - from[0], last[last.length - 1][1] - from[1]) > 1e-6
      )
        paths.push([from]);
      const points = paths[paths.length - 1];
      const tail = points[points.length - 1];
      if (Math.hypot(to[0] - tail[0], to[1] - tail[1]) >= MIN_STEP || points.length < 2)
        points.push(to);
      else points[points.length - 1] = to;
      redraw(state.colour);
      state.length += gap;
      touch();
    },
    finish: (keepIt, total) => {
      state.live = false;
      if (keepIt) state.strokes = total;
      else {
        pen.globalCompositeOperation = 'copy';
        pen.drawImage(kept, 0, 0);
        pen.globalCompositeOperation = 'source-over';
        touch();
      }
    },
    clear: () => {
      paths.length = 0;
      state.strokes = 0;
      state.live = false;
      state.length = 0;
      pen.clearRect(0, 0, SIZE, SIZE);
      touch();
    },
    thickAt: THICK_AT,
  };
};
