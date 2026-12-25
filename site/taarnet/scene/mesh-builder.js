import * as THREE from '../../assets/three/three.module.min.js';

const subtract = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a, b) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = v => {
  const length = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / length, v[1] / length, v[2] / length];
};

export const createBuilder = () => {
  const position = [],
    normal = [],
    day = [],
    night = [],
    index = [];

  const vertex = (point, direction, tone) => {
    position.push(point[0], point[1], point[2]);
    normal.push(direction[0], direction[1], direction[2]);
    day.push(tone.day[0], tone.day[1], tone.day[2]);
    night.push(tone.night[0], tone.night[1], tone.night[2]);
    return position.length / 3 - 1;
  };

  const fan = (points, tone, facing, normals) => {
    let flat = [0, 0, 0];
    for (let i = 1; i + 1 < points.length && Math.hypot(...flat) < 1e-9; i++)
      flat = cross(subtract(points[i], points[0]), subtract(points[i + 1], points[0]));
    flat = unit(flat);
    const towards = facing ?? (normals ? normals[0] : flat),
      flipped = dot(flat, towards) < 0;
    if (flipped) flat = flat.map(value => -value);
    const first = points.map((point, i) => vertex(point, normals ? normals[i] : flat, tone))[0];
    for (let i = 1; i + 1 < points.length; i++)
      if (flipped) index.push(first, first + i + 1, first + i);
      else index.push(first, first + i, first + i + 1);
  };

  const build = () => {
    const geometry = new THREE.BufferGeometry(),
      colours = {
        day: new THREE.Float32BufferAttribute(day, 3),
        night: new THREE.Float32BufferAttribute(night, 3),
      };
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
    geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
    geometry.setAttribute('color', colours.day);
    geometry.setIndex(index);
    geometry.userData.colours = colours;
    return geometry;
  };

  return {
    fan,
    quad: (a, b, c, d, tone, facing, normals) => fan([a, b, c, d], tone, facing, normals),
    build,
    get empty() {
      return index.length === 0;
    },
  };
};

export const paint = (geometry, night) => {
  const colours = geometry.userData.colours;
  if (colours) geometry.setAttribute('color', night ? colours.night : colours.day);
};

export const ribbon = (points, width, closed = false) => {
  const count = points.length,
    half = width / 2,
    sides = points.map((point, i) => {
      const before = points[closed ? (i - 1 + count) % count : Math.max(0, i - 1)],
        after = points[closed ? (i + 1) % count : Math.min(count - 1, i + 1)],
        length = Math.hypot(after[0] - before[0], after[1] - before[1]) || 1,
        nx = -(after[1] - before[1]) / length,
        ny = (after[0] - before[0]) / length;
      return [
        [point[0] + nx * half, point[1] + ny * half],
        [point[0] - nx * half, point[1] - ny * half],
      ];
    }),
    quads = [];
  for (let i = 0; i + 1 < count + (closed ? 1 : 0); i++) {
    const from = sides[i],
      to = sides[(i + 1) % count];
    quads.push([from[0], from[1], to[1], to[0]]);
  }
  return quads;
};

export const arcPoints = (cx, cy, radius, from, to, steps) =>
  Array.from({ length: steps + 1 }, (_, i) => {
    const angle = from + ((to - from) * i) / steps;
    return [cx + Math.cos(angle) * radius, cy + Math.sin(angle) * radius];
  });

export const lathe = (builder, place, profile, segments, tone, hull) => {
  const ring = i => (i / segments) * Math.PI * 2,
    slopes = profile.map((_, i) => {
      const before = profile[Math.max(0, i - 1)],
        after = profile[Math.min(profile.length - 1, i + 1)],
        length = Math.hypot(after[0] - before[0], after[1] - before[1]) || 1;
      return [(after[1] - before[1]) / length, -(after[0] - before[0]) / length];
    }),
    point = (row, i) =>
      place([
        Math.sin(ring(i)) * profile[row][0],
        profile[row][1],
        Math.cos(ring(i)) * profile[row][0],
      ]),
    direction = (row, i) =>
      place(
        [Math.sin(ring(i)) * slopes[row][0], slopes[row][1], Math.cos(ring(i)) * slopes[row][0]],
        true,
      );
  for (let row = 0; row + 1 < profile.length; row++)
    for (let i = 0; i < segments; i++) {
      const corners = [point(row, i), point(row, i + 1), point(row + 1, i + 1), point(row + 1, i)],
        normals = [
          direction(row, i),
          direction(row, i + 1),
          direction(row + 1, i + 1),
          direction(row + 1, i),
        ];
      if (profile[row][0] < 1e-6) {
        corners.shift();
        normals.shift();
      } else if (profile[row + 1][0] < 1e-6) {
        corners.pop();
        normals.pop();
      }
      builder.fan(corners, tone, undefined, normals);
      hull?.fan(corners, tone, undefined, normals);
    }
};

export const box = (builder, place, [u0, u1], [v0, v1], [n0, n1], tone, hull) => {
  const corner = (u, v, n) => place([u, v, n]),
    centre = [(u0 + u1) / 2, (v0 + v1) / 2, (n0 + n1) / 2],
    out = (u, v, n) => place([u - centre[0], v - centre[1], n - centre[2]], true),
    faces = [
      [
        [u0, v1, n0],
        [u0, v1, n1],
        [u1, v1, n1],
        [u1, v1, n0],
      ],
      [
        [u0, v0, n0],
        [u1, v0, n0],
        [u1, v0, n1],
        [u0, v0, n1],
      ],
      [
        [u0, v0, n1],
        [u1, v0, n1],
        [u1, v1, n1],
        [u0, v1, n1],
      ],
      [
        [u0, v0, n0],
        [u0, v1, n0],
        [u1, v1, n0],
        [u1, v0, n0],
      ],
      [
        [u0, v0, n0],
        [u0, v0, n1],
        [u0, v1, n1],
        [u0, v1, n0],
      ],
      [
        [u1, v0, n0],
        [u1, v1, n0],
        [u1, v1, n1],
        [u1, v0, n1],
      ],
    ];
  for (const face of faces) {
    const points = face.map(([u, v, n]) => corner(u, v, n)),
      middle = face.reduce((sum, c) => sum.map((value, i) => value + c[i] / 4), [0, 0, 0]),
      facing = out(...middle);
    builder.fan(points, tone, facing);
    hull?.fan(
      points,
      tone,
      facing,
      face.map(([u, v, n]) => unit(out(u, v, n))),
    );
  }
};
