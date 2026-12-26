import { THREE } from './materials.js';
import { shapeFrom } from './solids.js';

const cutter = points => {
  const between = new Map();
  return (a, b, share) => {
    const key = a < b ? `${a}_${b}` : `${b}_${a}`;
    if (!between.has(key)) {
      between.set(key, points.length);
      points.push([0, 1].map(k => points[a][k] + (points[b][k] - points[a][k]) * share));
    }
    return between.get(key);
  };
};

const cutAlong = (points, triangles, [across, over, edge]) => {
  const middle = cutter(points);
  const side = i => across * points[i][0] + over * points[i][1] - edge;
  const out = [];
  for (const triangle of triangles) {
    const off = triangle.map(side).map(v => (Math.abs(v) < 1e-5 ? 0 : v));
    if (!(Math.min(...off) < 0 && Math.max(...off) > 0)) {
      out.push(triangle);
      continue;
    }
    const lone = off.findIndex((v, i) => {
      const [p, q] = [off[(i + 1) % 3], off[(i + 2) % 3]];
      return v === 0 ? p * q < 0 : v * p <= 0 && v * q <= 0;
    });
    const [a, b, c] = [0, 1, 2].map(k => triangle[(lone + k) % 3]);
    const [da, db, dc] = [0, 1, 2].map(k => off[(lone + k) % 3]);
    if (da === 0) {
      const m = middle(b, c, db / (db - dc));
      out.push([a, b, m], [a, m, c]);
      continue;
    }
    const m = db === 0 ? b : middle(a, b, da / (da - db));
    const n = dc === 0 ? c : middle(a, c, da / (da - dc));
    out.push([a, m, n]);
    if (m !== b) out.push([m, b, n]);
    if (n !== c) out.push([b, c, n]);
  }
  return out;
};

const splitLong = (points, triangles, reach) => {
  const middle = cutter(points);
  const long = (a, b) =>
    Math.hypot(points[a][0] - points[b][0], points[a][1] - points[b][1]) > reach;
  const out = [];
  let split = false;
  for (const [a, b, c] of triangles) {
    const cuts = [
      [a, b, c],
      [b, c, a],
      [c, a, b],
    ].filter(([p, q]) => long(p, q));
    if (!cuts.length) {
      out.push([a, b, c]);
      continue;
    }
    split = true;
    if (cuts.length === 3) {
      const [m, n, o] = [middle(a, b, 0.5), middle(b, c, 0.5), middle(c, a, 0.5)];
      out.push([a, m, o], [m, b, n], [o, n, c], [m, n, o]);
    } else if (cuts.length === 1) {
      const [p, q, r] = cuts[0];
      const m = middle(p, q, 0.5);
      out.push([p, m, r], [m, q, r]);
    } else {
      const [p, q, r] = cuts.find(([, q2]) => cuts.some(([p3]) => p3 === q2));
      const m = middle(p, q, 0.5);
      const n = middle(q, r, 0.5);
      out.push([m, q, n], [p, m, n], [p, n, r]);
    }
  }
  return [out, split];
};

const triangulate = (outline, curve) => {
  const flat = new THREE.ShapeGeometry(outline, curve);
  const at = flat.attributes.position;
  const points = Array.from({ length: at.count }, (_, i) => [at.getX(i), at.getY(i)]);
  const triangles = [];
  for (let i = 0; i < flat.index.count; i += 3)
    triangles.push([0, 1, 2].map(k => flat.index.getX(i + k)));
  return [points, triangles];
};

const thicken = (points, triangles, depth) => {
  const position = [];
  const edges = new Map();
  const half = depth / 2;
  const push = (i, z) => position.push(...points[i], z);
  for (const [a, b, c] of triangles) {
    const area =
      (points[b][0] - points[a][0]) * (points[c][1] - points[a][1]) -
      (points[c][0] - points[a][0]) * (points[b][1] - points[a][1]);
    const [p, q, r] = area > 0 ? [a, b, c] : [a, c, b];
    if (Math.abs(area) < 1e-8) continue;
    (push(p, half), push(q, half), push(r, half));
    (push(p, -half), push(r, -half), push(q, -half));
    for (const [from, to] of [
      [p, q],
      [q, r],
      [r, p],
    ])
      if (!edges.delete(`${to}_${from}`)) edges.set(`${from}_${to}`, [from, to]);
  }
  for (const [from, to] of edges.values()) {
    (push(from, half), push(from, -half), push(to, half));
    (push(to, half), push(from, -half), push(to, -half));
  }
  return position;
};

export const sheet = (outline, { cuts = [], reach = 9, depth = 0.05, curve = 10 } = {}) => {
  const [points, flat] = triangulate(outline, curve);
  let triangles = flat;
  for (const cut of cuts) triangles = cutAlong(points, triangles, cut);
  for (let round = 0, more = true; more && round < 6; round++)
    [triangles, more] = splitLong(points, triangles, reach);
  const shape = new THREE.BufferGeometry();
  shape.setAttribute(
    'position',
    new THREE.Float32BufferAttribute(thicken(points, triangles, depth), 3),
  );
  shape.computeVertexNormals();
  return shape;
};

export const cutout = (points, depth = 0.04) => sheet(shapeFrom(points), { depth });
