import { THREE } from './materials.js';

export const box = (width, height, depth) => new THREE.BoxGeometry(width, height, depth);
export const ball = (radius, wide = 14, tall = 10) => new THREE.SphereGeometry(radius, wide, tall);

export const rod = (top, bottom, height, sides = 10) =>
  new THREE.CylinderGeometry(top, bottom, height, sides);

export const lathe = (points, spokes = 30) =>
  new THREE.LatheGeometry(
    points.map(([x, y]) => new THREE.Vector2(x, y)),
    spokes,
  );

export const tube = (points, radius, steps = 24, sides = 7, closed = false) =>
  new THREE.TubeGeometry(
    new THREE.CatmullRomCurve3(
      points.map(point => new THREE.Vector3(...point)),
      closed,
    ),
    steps,
    radius,
    sides,
    closed,
  );

export const shapeFrom = (points, holes = []) => {
  const shape = new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y)));
  for (const [x, y, radius] of holes) {
    const hole = new THREE.Path();
    hole.absarc(x, y, radius, 0, Math.PI * 2, true);
    shape.holes.push(hole);
  }
  return shape;
};

export const slab = (shape, depth, bevel = 0, curveSegments = 14) => {
  const body = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: bevel > 0,
    bevelSize: bevel,
    bevelThickness: bevel,
    bevelSegments: 2,
    curveSegments,
  });
  body.translate(0, 0, -depth / 2);
  return body;
};
