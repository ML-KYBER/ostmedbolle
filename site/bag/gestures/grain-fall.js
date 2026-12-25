import * as THREE from '../../assets/three/three.module.min.js';
import { PEPPER_COLOUR, SALT_COLOUR } from '../bun/colours.js';
import { onTop } from './prop-parts.js';

const GRAVITY = 5.2;
const CAP = 90;
const BOUNCE = { peber: 0.42, salt: 0.22 };

export const createFall = (stage, motion, parent, onLand) => {
  const kinds = {};
  const dummy = new THREE.Object3D();
  const live = [];
  let stop = null;

  const kind = name => {
    if (kinds[name]) return kinds[name];
    const geometry =
      name === 'peber'
        ? new THREE.IcosahedronGeometry(0.03, 0)
        : new THREE.BoxGeometry(0.052, 0.052, 0.052);
    const mesh = new THREE.InstancedMesh(
      geometry,
      stage.kit.toon(name === 'peber' ? PEPPER_COLOUR : SALT_COLOUR),
      CAP,
    );
    mesh.count = 0;
    mesh.frustumCulled = false;
    onTop(stage, mesh);
    parent.add(mesh);
    kinds[name] = { mesh, geometry };
    return kinds[name];
  };

  const draw = () => {
    for (const name of Object.keys(kinds)) {
      const { mesh } = kinds[name];
      let count = 0;
      for (const grain of live) {
        if (grain.kind !== name) continue;
        dummy.position.set(grain.x, grain.y, grain.z);
        dummy.rotation.set(grain.spin, grain.spin * 2, grain.spin * 3);
        dummy.scale.setScalar(grain.size);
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
          grain.vy = -grain.vy * BOUNCE[grain.kind];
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

  const spawn = (name, x, z, { floor, height, spread, count, size = 1 }) => {
    kind(name);
    for (let i = 0; i < count; i++) {
      const turn = Math.random() * Math.PI * 2,
        out = Math.sqrt(Math.random()) * spread;
      const grain = {
        kind: name,
        x: x + Math.cos(turn) * out * 0.35,
        z: z + Math.sin(turn) * out * 0.35,
        y: height + Math.random() * 0.25,
        floor,
        vx: Math.cos(turn) * out * 1.6,
        vz: Math.sin(turn) * out * 1.6,
        vy: -0.3 - Math.random() * 0.6,
        spin: Math.random() * 6,
        bounces: 0,
        size,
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
    get busy() {
      return live.length > 0;
    },
    dispose: () => {
      stop?.();
      live.length = 0;
      for (const { mesh, geometry } of Object.values(kinds)) {
        mesh.removeFromParent();
        geometry.dispose();
        mesh.material.dispose();
      }
    },
  };
};
