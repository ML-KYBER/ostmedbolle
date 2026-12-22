import { THREE, glow, isNight, createModel, ball } from '../kit.js';

export const TAU = Math.PI * 2;

export const pairs = numbers =>
  Array.from({ length: numbers.length / 2 }, (_, i) => [numbers[i * 2], numbers[i * 2 + 1]]);

const matrixFor = ({ at = [0, 0, 0], turn = [0, 0, 0], scale = 1 }) =>
  new THREE.Matrix4().compose(
    new THREE.Vector3(...at),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(...turn, 'YXZ')),
    Array.isArray(scale) ? new THREE.Vector3(...scale) : new THREE.Vector3().setScalar(scale),
  );

export const within = (model, place) => {
  const api = {
    add(shape, tone, { line, lamp, ...local } = {}) {
      const matrix = matrixFor(local),
        back = matrix.clone().invert(),
        facing = new THREE.Matrix3().setFromMatrix4(matrix).transpose(),
        spot = new THREE.Vector3(),
        way = new THREE.Vector3(),
        moved = shape.clone().applyMatrix4(matrix),
        paint =
          typeof tone === 'string'
            ? tone
            : (x, y, z, nx, ny, nz) => {
                spot.set(x, y, z).applyMatrix4(back);
                way.set(nx, ny, nz).applyMatrix3(facing).normalize();
                return tone(...spot.toArray(), ...way.toArray());
              };
      model.add(moved, paint, { line, lamp, ...place });
      return api;
    },
  };
  return api;
};

export const facet = shape => {
  const flat = shape.index ? shape.toNonIndexed() : shape;
  flat.computeVertexNormals();
  return flat;
};

export const spar = (from, to, start, end = start, sides = 6) => {
  const a = new THREE.Vector3(...from),
    b = new THREE.Vector3(...to),
    way = b.clone().sub(a),
    body = new THREE.CylinderGeometry(end, start, way.length(), sides);
  body.applyQuaternion(
    new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), way.clone().normalize()),
  );
  body.translate(...a.add(b).multiplyScalar(0.5).toArray());
  return body;
};

const value = (entry, angle) => (typeof entry === 'function' ? entry(angle) : entry);

export const land = (rows, reach = () => 1, spokes = 40) => {
  const position = [0, value(rows[0][1], 0), 0],
    index = [],
    at = (row, spoke) => 1 + row * spokes + (spoke % spokes);
  for (const [radius, height] of rows)
    for (let spoke = 0; spoke < spokes; spoke++) {
      const angle = (spoke / spokes) * TAU,
        out = value(radius, angle) * reach(angle);
      position.push(Math.cos(angle) * out, value(height, angle), Math.sin(angle) * out);
    }
  for (let spoke = 0; spoke < spokes; spoke++) index.push(0, at(0, spoke + 1), at(0, spoke));
  for (let row = 0; row < rows.length - 1; row++)
    for (let spoke = 0; spoke < spokes; spoke++)
      index.push(
        at(row, spoke),
        at(row, spoke + 1),
        at(row + 1, spoke),
        at(row + 1, spoke),
        at(row, spoke + 1),
        at(row + 1, spoke + 1),
      );
  const body = new THREE.BufferGeometry();
  body.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  body.setIndex(index);
  body.computeVertexNormals();
  return body;
};

export const fingers = (angle, count, seed = 0) =>
  0.55 * Math.pow(Math.max(0, Math.sin(angle * count + seed)), 2) +
  Math.pow(Math.max(0, Math.sin(angle * Math.round(count * 0.62) + seed * 2 + 1)), 4);

export const spike = (radius, height, { sides = 6, seed = 0, lean = [0, 0], rows = 4 } = {}) => {
  const profile = [];
  for (let row = 0; row <= rows; row++) {
    const part = row / rows;
    profile.push([
      angle =>
        radius *
        (0.12 + 0.88 * Math.pow(part, 0.85)) *
        (1 + 0.22 * Math.sin(angle * 2 + seed + row * 1.7) + 0.12 * Math.sin(angle * 3 + seed * 3)),
      angle => height * (1 - part) + 0.05 * height * Math.sin(angle * 2 + seed * 5 + row),
    ]);
  }
  const body = land(profile, undefined, sides),
    at = body.attributes.position;
  for (let i = 0; i < at.count; i++) {
    const up = Math.pow(Math.max(0, at.getY(i) / height), 1.4);
    at.setX(i, at.getX(i) + lean[0] * up);
    at.setZ(i, at.getZ(i) + lean[1] * up);
  }
  return facet(body);
};

export const bend = (shape, move) => {
  const at = shape.attributes.position,
    spot = [0, 0, 0];
  for (let i = 0; i < at.count; i++) {
    spot[0] = at.getX(i);
    spot[1] = at.getY(i);
    spot[2] = at.getZ(i);
    move(spot);
    at.setXYZ(i, spot[0], spot[1], spot[2]);
  }
  shape.computeVertexNormals();
  return shape;
};

export const ribbon = (points, width, steps = 8, closed = false) => {
  const curve = new THREE.CatmullRomCurve3(
      points.map(([x, y]) => new THREE.Vector3(x, y, 0)),
      closed,
    ),
    position = [],
    index = [];
  for (let i = 0; i <= steps; i++) {
    const spot = curve.getPoint(i / steps),
      way = curve.getTangent(i / steps),
      half = (width / 2) * (0.82 + 0.18 * Math.sin((i / steps) * Math.PI));
    position.push(spot.x - way.y * half, spot.y + way.x * half, 0);
    position.push(spot.x + way.y * half, spot.y - way.x * half, 0);
    if (i < steps) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 2, i * 2 + 1, i * 2 + 3);
  }
  const body = new THREE.BufferGeometry();
  body.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  body.setIndex(index);
  body.computeVertexNormals();
  return body;
};

export const alive = (group, move) => {
  const bodies = group.children.map(mesh => {
      mesh.frustumCulled = false;
      return {
        at: mesh.geometry.attributes.position,
        rest: mesh.geometry.attributes.position.array.slice(),
      };
    }),
    spot = [0, 0, 0];
  return t => {
    for (let b = 0; b < bodies.length; b++) {
      const { at, rest } = bodies[b],
        out = at.array;
      for (let i = 0; i < rest.length; i += 3) {
        spot[0] = rest[i];
        spot[1] = rest[i + 1];
        spot[2] = rest[i + 2];
        move(spot, t);
        out[i] = spot[0];
        out[i + 1] = spot[1];
        out[i + 2] = spot[2];
      }
      at.needsUpdate = true;
    }
  };
};

export const waving = (group, length, { reach = 0.16, speed = 5, waves = 1.2 } = {}) =>
  alive(group, (spot, t) => {
    const part = Math.max(0, spot[0] / length);
    spot[2] += Math.sin(part * waves * TAU - t * speed) * reach * length * part;
    spot[1] += Math.sin(part * 4 - t * speed * 0.7) * 0.05 * length * part;
  });

export const halo = (size, at, strength, tone) => {
  const shine = glow(size, tone, strength);
  shine.position.set(...at);
  return shine;
};

export const shineWhen = (shine, on) => {
  shine.userData.wanted = on;
  shine.visible = on && isNight();
};

export const smoke = ({ at, count = 5, size = 0.5, rise = 5, drift = 1.6, tone = '#fffaf0' }) => {
  const puffs = createModel()
    .add(ball(1, 9, 6), tone, { line: 1.4 })
    .instances(count);
  puffs.group.position.set(...at);
  return {
    group: puffs.group,
    update(t) {
      for (let i = 0; i < count; i++) {
        const part = (t * 0.13 + i / count) % 1;
        puffs.set(
          i,
          drift * part * part + 0.25 * Math.sin(part * 7 + i),
          rise * part,
          0.2 * Math.sin(i * 2 + part * 4),
          i,
          0,
          size * Math.sin(Math.PI * Math.min(1, part * 1.02 + 0.06)) * (0.55 + part),
        );
      }
    },
  };
};
