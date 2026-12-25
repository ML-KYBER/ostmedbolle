import * as THREE from '../../assets/three/three.module.min.js';
import { PEPPER_COLOUR, SALT_COLOUR } from '../bun/colours.js';
import { onTop } from './prop-parts.js';

const GRAVITY = 5.2;
const MOST = 90;
const KINDS = {
  peber: {
    colour: PEPPER_COLOUR,
    bounce: 0.42,
    shape: () => new THREE.IcosahedronGeometry(0.03, 0),
  },
  salt: {
    colour: SALT_COLOUR,
    bounce: 0.22,
    shape: () => new THREE.BoxGeometry(0.052, 0.052, 0.052),
  },
};

export const createFall = (stage, motion, parent, onLand) => {
  const meshes = {};
  const dummy = new THREE.Object3D();
  const live = [];
  let stop = null;

  const addMesh = kind => {
    const { shape, colour } = KINDS[kind];
    const mesh = new THREE.InstancedMesh(shape(), stage.kit.toon(colour), MOST);
    mesh.count = 0;
    mesh.frustumCulled = false;
    parent.add(onTop(stage, mesh));
    return mesh;
  };

  const draw = () => {
    for (const [kind, mesh] of Object.entries(meshes)) {
      let count = 0;
      for (const grain of live) {
        if (grain.kind !== kind) continue;
        dummy.position.set(grain.x, grain.y, grain.z);
        dummy.rotation.set(grain.spin, grain.spin * 2, grain.spin * 3);
        dummy.updateMatrix();
        mesh.setMatrixAt(count++, dummy.matrix);
      }
      mesh.count = count;
      mesh.instanceMatrix.needsUpdate = true;
    }
  };

  const step = dt => {
    for (let i = live.length - 1; i >= 0; i--) {
      const grain = live[i];
      grain.vy -= GRAVITY * dt;
      grain.x += grain.vx * dt;
      grain.z += grain.vz * dt;
      grain.y += grain.vy * dt;
      grain.spin += dt * 8;
      if (grain.y <= grain.floor) {
        grain.y = grain.floor;
        if (grain.bounces < 2 && Math.abs(grain.vy) > 0.4) {
          grain.vy = -grain.vy * KINDS[grain.kind].bounce;
          grain.vx *= 0.5;
          grain.vz *= 0.5;
          grain.bounces += 1;
        } else {
          live.splice(i, 1);
          onLand(grain);
        }
      }
    }
    draw();
    if (!live.length) {
      stop = null;
      return false;
    }
    return true;
  };

  const spawn = (kind, { x, z }, { floor, height, spread, count }) => {
    meshes[kind] ??= addMesh(kind);
    for (let i = 0; i < count; i++) {
      const turn = Math.random() * Math.PI * 2;
      const out = Math.sqrt(Math.random()) * spread;
      const grain = {
        kind,
        x: x + Math.cos(turn) * out * 0.35,
        z: z + Math.sin(turn) * out * 0.35,
        y: height + Math.random() * 0.25,
        floor,
        vx: Math.cos(turn) * out * 1.6,
        vz: Math.sin(turn) * out * 1.6,
        vy: -0.3 - Math.random() * 0.6,
        spin: Math.random() * 6,
        bounces: 0,
      };
      if (motion.still) {
        grain.x = x + Math.cos(turn) * out;
        grain.z = z + Math.sin(turn) * out;
        onLand(grain);
      } else live.push(grain);
    }
    if (live.length && !stop) stop = motion.run(step);
  };

  return {
    spawn,
    dispose: () => {
      stop?.();
      live.length = 0;
      for (const mesh of Object.values(meshes)) {
        mesh.removeFromParent();
        mesh.geometry.dispose();
        mesh.material.dispose();
      }
    },
  };
};
