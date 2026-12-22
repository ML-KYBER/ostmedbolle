import { THREE } from '../kit.js';

export const loft = (rings, { inward = false, caps = false, closed = true, loop = false } = {}) => {
  const count = rings[0].length,
    points = rings.flat(),
    index = [],
    middle = points.reduce((sum, p) => sum.map((v, i) => v + p[i] / points.length), [0, 0, 0]),
    last = loop ? rings.length : rings.length - 1;
  for (let row = 0; row < last; row++)
    for (let i = 0; i < (closed ? count : count - 1); i++) {
      const a = row * count + i,
        b = row * count + ((i + 1) % count),
        c = ((row + 1) % rings.length) * count + i,
        d = ((row + 1) % rings.length) * count + ((i + 1) % count);
      index.push(a, b, c, b, d, c);
    }
  if (caps)
    for (const [row, turned] of [
      [0, true],
      [rings.length - 1, false],
    ]) {
      const from = points.length;
      points.push(...rings[row]);
      for (let i = 1; i < count - 1; i++)
        index.push(...(turned ? [from, from + i + 1, from + i] : [from, from + i, from + i + 1]));
    }
  let volume = 0;
  const a = new THREE.Vector3(),
    b = new THREE.Vector3(),
    c = new THREE.Vector3(),
    at = new THREE.Vector3(...middle);
  for (let i = 0; i < index.length; i += 3) {
    a.set(...points[index[i]]).sub(at);
    b.set(...points[index[i + 1]]).sub(at);
    c.set(...points[index[i + 2]]).sub(at);
    volume += a.dot(b.cross(c));
  }
  if (volume < 0 !== inward)
    for (let i = 0; i < index.length; i += 3) [index[i], index[i + 1]] = [index[i + 1], index[i]];
  const shape = new THREE.BufferGeometry();
  shape.setAttribute('position', new THREE.Float32BufferAttribute(points.flat(), 3));
  shape.setIndex(index);
  shape.computeVertexNormals();
  return shape;
};

export const curveThrough = (stops, column) => {
  const slope = i => {
    const before = stops[Math.max(0, i - 1)],
      after = stops[Math.min(stops.length - 1, i + 1)];
    return (after[column] - before[column]) / (after[0] - before[0]);
  };
  return where => {
    let i = 0;
    while (i < stops.length - 2 && where > stops[i + 1][0]) i++;
    const from = stops[i],
      to = stops[i + 1],
      gap = to[0] - from[0],
      s = Math.min(1, Math.max(0, (where - from[0]) / gap)),
      s2 = s * s,
      s3 = s2 * s;
    return (
      (2 * s3 - 3 * s2 + 1) * from[column] +
      (s3 - 2 * s2 + s) * gap * slope(i) +
      (3 * s2 - 2 * s3) * to[column] +
      (s3 - s2) * gap * slope(i + 1)
    );
  };
};

export const body = (stops, { sides = 12, parts = 2 } = {}) => {
  const full = stops.map(([z, y, wide, up, down = up]) => [z, y, wide, up, down]),
    [y, wide, up, down] = [1, 2, 3, 4].map(column => curveThrough(full, column)),
    size = (read, z) => Math.max(0.0005, read(z)),
    point = (z, angle) => {
      const s = Math.sin(angle);
      return [Math.cos(angle) * size(wide, z), y(z) + s * (s > 0 ? size(up, z) : size(down, z)), z];
    },
    rows = full
      .slice(0, -1)
      .flatMap(([z], i) =>
        Array.from({ length: parts }, (_, k) => z + ((full[i + 1][0] - z) * k) / parts),
      )
      .concat(full.at(-1)[0]),
    shape = loft(
      rows.map(z => Array.from({ length: sides }, (_, i) => point(z, (i / sides) * Math.PI * 2))),
    ),
    angle = (px, py, pz) => {
      const lift = py - y(pz);
      return Math.atan2(lift / size(lift > 0 ? up : down, pz), px / size(wide, pz));
    },
    slope = (px, py, pz) => {
      const turn = angle(px, py, pz);
      return Math.asin(Math.sin(turn));
    },
    normal = (z, turn) => {
      const at = new THREE.Vector3(...point(z, turn)),
        along = new THREE.Vector3(...point(z + 0.01, turn)).sub(at),
        around = new THREE.Vector3(...point(z, turn + 0.05)).sub(at);
      return around.cross(along).normalize();
    };
  return { shape, point, slope, normal, height: y };
};

const UP = new THREE.Vector3(0, 0, 1);
export const stick = (shape, at, facing) => {
  const placed = shape.clone();
  placed.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, facing));
  placed.translate(...at);
  return placed;
};

export const patch = (radius, sides = 7, squash = 1) => {
  const shape = new THREE.CircleGeometry(radius, sides);
  shape.scale(1, squash, 1);
  shape.translate(0, 0, 0.004);
  return shape;
};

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
  const middle = cutter(points),
    side = i => across * points[i][0] + over * points[i][1] - edge,
    out = [];
  for (const triangle of triangles) {
    const off = triangle.map(side).map(v => (Math.abs(v) < 1e-5 ? 0 : v));
    if (!(Math.min(...off) < 0 && Math.max(...off) > 0)) {
      out.push(triangle);
      continue;
    }
    const lone = off.findIndex((v, i) => {
        const [p, q] = [off[(i + 1) % 3], off[(i + 2) % 3]];
        return v === 0 ? p * q < 0 : v * p <= 0 && v * q <= 0;
      }),
      [a, b, c] = [0, 1, 2].map(k => triangle[(lone + k) % 3]),
      [da, db, dc] = [0, 1, 2].map(k => off[(lone + k) % 3]);
    if (da === 0) {
      const m = middle(b, c, db / (db - dc));
      out.push([a, b, m], [a, m, c]);
      continue;
    }
    const m = db === 0 ? b : middle(a, b, da / (da - db)),
      n = dc === 0 ? c : middle(a, c, da / (da - dc));
    out.push([a, m, n]);
    if (m !== b) out.push([m, b, n]);
    if (n !== c) out.push([b, c, n]);
  }
  return out;
};

const splitLong = (points, triangles, reach) => {
  const middle = cutter(points),
    long = (a, b) => Math.hypot(points[a][0] - points[b][0], points[a][1] - points[b][1]) > reach,
    out = [];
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
      const [p, q, r] = cuts[0],
        m = middle(p, q, 0.5);
      out.push([p, m, r], [m, q, r]);
    } else {
      const [p, q, r] = cuts.find(([, q2]) => cuts.some(([p3]) => p3 === q2)),
        m = middle(p, q, 0.5),
        n = middle(q, r, 0.5);
      out.push([m, q, n], [p, m, n], [p, n, r]);
    }
  }
  return [out, split];
};

export const sheet = (outline, { cuts = [], reach = 9, depth = 0.05, curve = 10 } = {}) => {
  const flat = new THREE.ShapeGeometry(outline, curve),
    at = flat.attributes.position,
    points = Array.from({ length: at.count }, (_, i) => [at.getX(i), at.getY(i)]);
  let triangles = [];
  for (let i = 0; i < flat.index.count; i += 3)
    triangles.push([0, 1, 2].map(k => flat.index.getX(i + k)));
  for (const cut of cuts) triangles = cutAlong(points, triangles, cut);
  for (let round = 0, more = true; more && round < 6; round++)
    [triangles, more] = splitLong(points, triangles, reach);
  const position = [],
    edges = new Map(),
    half = depth / 2,
    push = (i, z) => position.push(...points[i], z);
  for (const [a, b, c] of triangles) {
    const area =
        (points[b][0] - points[a][0]) * (points[c][1] - points[a][1]) -
        (points[c][0] - points[a][0]) * (points[b][1] - points[a][1]),
      [p, q, r] = area > 0 ? [a, b, c] : [a, c, b];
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
  const shape = new THREE.BufferGeometry();
  shape.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  shape.computeVertexNormals();
  return shape;
};
