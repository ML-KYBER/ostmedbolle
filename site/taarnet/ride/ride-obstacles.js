import * as THREE from '../../assets/three/three.module.min.js';
import { createBuilder, box, lathe, paint } from '../scene/mesh-builder.js';
import { TONES, linearOf } from '../scene/tones.js';
import { inkMaterial, toonMaterial } from '../scene/toon-kit.js';
import { REACH } from './ride-course.js';
import { NICHES_PER_TURN } from '../scene/layout.js';
import { WALK_RADIUS } from '../scene/measures.js';

const SLOT_ANGLE = (Math.PI * 2) / NICHES_PER_TURN;
const CAPACITY = 10;
const AHEAD = 11;
const BEHIND = 3;
const SLOPE = Math.atan2(4.4 / NICHES_PER_TURN, SLOT_ANGLE * WALK_RADIUS);

const tone = (day, night) => ({ day: linearOf(day), night: linearOf(night) });
const COLOURS = {
  bucket: tone('#ff632c', '#c94f2a'),
  rim: tone('#ffb43f', '#e8a93a'),
};

const same = vector => vector;

const bucketShape = () => {
  const lit = createBuilder(),
    hull = createBuilder();
  lathe(
    lit,
    same,
    [
      [0, 0],
      [0.13, 0],
      [0.18, 0.32],
      [0.17, 0.32],
      [0.13, 0.3],
      [0, 0.3],
    ],
    10,
    COLOURS.bucket,
    hull,
  );
  lathe(
    lit,
    same,
    [
      [0.18, 0.32],
      [0.19, 0.335],
      [0.17, 0.335],
    ],
    10,
    COLOURS.rim,
    hull,
  );
  return { lit: lit.build(), hull: hull.build() };
};

const benchShape = () => {
  const lit = createBuilder(),
    hull = createBuilder();
  box(lit, same, [-0.45, 0.45], [0.24, 0.3], [-0.13, 0.13], TONES.woodLight, hull);
  for (const x of [-0.36, 0.36])
    for (const z of [-0.09, 0.09])
      box(lit, same, [x - 0.03, x + 0.03], [0, 0.24], [z - 0.03, z + 0.03], TONES.wood, hull);
  box(lit, same, [-0.45, 0.45], [0.3, 0.52], [-0.13, -0.1], TONES.wood, hull);
  return { lit: lit.build(), hull: hull.build() };
};

export const createRideObstacles = (parent, layout, course) => {
  const shapes = { bucket: bucketShape(), bench: benchShape() },
    material = toonMaterial({ vertexColors: true }),
    ink = inkMaterial(),
    group = new THREE.Group(),
    meshes = {},
    hulls = {},
    matrix = new THREE.Matrix4(),
    spot = new THREE.Vector3(),
    turn = new THREE.Quaternion(),
    tilt = new THREE.Quaternion(),
    placed = new THREE.Quaternion(),
    one = new THREE.Vector3(1, 1, 1),
    up = new THREE.Vector3(0, 1, 0),
    across = new THREE.Vector3(0, 0, 1);
  for (const [kind, shape] of Object.entries(shapes)) {
    const mesh = new THREE.InstancedMesh(shape.lit, material, CAPACITY),
      hull = new THREE.InstancedMesh(shape.hull, ink, CAPACITY);
    hull.instanceMatrix = mesh.instanceMatrix;
    for (const part of [mesh, hull]) {
      part.frustumCulled = false;
      part.count = 0;
      group.add(part);
    }
    meshes[kind] = mesh;
    hulls[kind] = hull;
  }
  group.visible = false;
  group.name = 'rejse';
  parent.add(group);

  const update = slot => {
    const counts = { bucket: 0, bench: 0 };
    for (const item of course) {
      if (item.slot > slot + AHEAD || item.slot < slot - BEHIND) continue;
      const at = counts[item.kind];
      if (at >= CAPACITY) continue;
      const { angle, y } = layout.at(item.slot),
        radius = WALK_RADIUS - item.across * REACH;
      spot.set(radius * Math.sin(angle), y, radius * Math.cos(angle));
      turn.setFromAxisAngle(up, angle);
      tilt.setFromAxisAngle(across, layout.onFlat(item.slot) ? 0 : SLOPE);
      meshes[item.kind].setMatrixAt(
        at,
        matrix.compose(spot, placed.copy(turn).multiply(tilt), one),
      );
      counts[item.kind] = at + 1;
    }
    for (const kind of Object.keys(meshes)) {
      meshes[kind].count = hulls[kind].count = counts[kind];
      meshes[kind].instanceMatrix.needsUpdate = true;
    }
  };

  return {
    group,
    update,
    show: on => {
      group.visible = on;
      if (!on) for (const kind of Object.keys(meshes)) meshes[kind].count = hulls[kind].count = 0;
    },
    setNight: night => Object.values(shapes).forEach(({ lit }) => paint(lit, night)),
    dispose: () => {
      parent.remove(group);
      material.dispose();
      ink.dispose();
      Object.values(shapes).forEach(({ lit, hull }) => (lit.dispose(), hull.dispose()));
      Object.values(meshes).forEach(mesh => mesh.dispose());
      Object.values(hulls).forEach(mesh => mesh.dispose());
    },
  };
};
