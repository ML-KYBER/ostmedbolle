import * as THREE from '../../assets/three/three.module.min.js';
import { colour } from '../stage/toon-kit.js';

const FAR = -999;
const STEAM_WINDOW = 1.2;
const STEAM_PAUSE = 3.6;
const WISP_GAP = 0.32;
const WISP_SEGMENTS = 12;

const wispGeometry = () => {
  const geometry = new THREE.PlaneGeometry(1, 1, 1, WISP_SEGMENTS);
  geometry.translate(0, 0.5, 0);
  const position = geometry.attributes.position;
  for (let i = 0; i < position.count; i++) {
    const along = position.getY(i);
    position.setX(i, position.getX(i) * (1 - 0.7 * along) + Math.sin(along * Math.PI * 2.2) * 1.3);
  }
  return geometry;
};

export const createPuffs = (
  kit,
  rgb,
  {
    count = 7,
    lined = true,
    wisps = !lined,
    opacity = wisps ? 0.78 : 0.5,
    emitFor = wisps ? STEAM_WINDOW : Infinity,
  } = {},
) => {
  const geometry = wisps ? wispGeometry() : new THREE.SphereGeometry(1, 12, 8);
  const material = wisps
    ? new THREE.MeshBasicMaterial({
        color: colour(rgb),
        transparent: true,
        opacity,
        depthWrite: false,
        side: THREE.DoubleSide,
      })
    : kit.toon(rgb, lined ? {} : { transparent: true, opacity, depthWrite: false });
  const mesh = new THREE.InstancedMesh(geometry, material, count);
  if (lined) kit.outline(mesh);
  mesh.frustumCulled = false;
  kit.track(geometry, material);
  const puffs = Array.from({ length: count }, () => ({
    age: 1,
    life: 1,
    x: 0,
    y: 0,
    z: 0,
    drift: 0,
    size: 0,
    vx: 0,
    vz: 0,
    rise: 0.34,
  }));
  const dummy = new THREE.Object3D();
  let next = 0,
    live = 0,
    burst = -STEAM_PAUSE,
    lastEmit = -STEAM_PAUSE;

  const write = () => {
    puffs.forEach((puff, i) => {
      const t = puff.age / puff.life,
        alive = t < 1;
      if (wisps) {
        const grow = Math.min(1, t / 0.4),
          fade = alive ? 1 - Math.max(0, (t - 0.45) / 0.55) : 0,
          height = puff.size * 8.5 * grow;
        dummy.position.set(
          puff.x + Math.sin(puff.age * 1.8 + puff.drift) * 0.04,
          alive ? puff.y + puff.age * puff.rise * 0.3 : FAR,
          puff.z,
        );
        dummy.rotation.z = Math.sin(puff.age * 1.6 + puff.drift) * 0.16;
        dummy.scale.set(Math.max(0.0001, height * 0.13 * fade), Math.max(0.0001, height), 1);
      } else {
        const swell = alive ? Math.min(1, t / 0.25) * (1 - Math.max(0, (t - 0.55) / 0.45) ** 2) : 0;
        dummy.position.set(
          puff.x + puff.vx * puff.age + Math.sin(puff.age * 2.2 + puff.drift) * 0.07,
          alive ? puff.y + puff.age * puff.rise : FAR,
          puff.z + puff.vz * puff.age,
        );
        dummy.scale.setScalar(Math.max(0.0001, puff.size * swell));
      }
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
  };
  write();

  return {
    mesh,
    emit: (x, y, z, size = 0.1, { vx = 0, vz = 0, rise = lined ? 0.34 : 0.5, life = 0 } = {}) => {
      const now = performance.now() / 1000;
      if (emitFor !== Infinity) {
        if (now - burst > STEAM_PAUSE) burst = now;
        if (now - burst > emitFor) return;
      }
      if (wisps) {
        if (now - lastEmit < WISP_GAP) return;
        lastEmit = now;
      }
      Object.assign(puffs[next], {
        age: 0,
        life: life || (wisps ? 1.9 + (next % 3) * 0.15 : lined ? 1.5 + (next % 3) * 0.25 : 0.9),
        x,
        y,
        z,
        drift: next * 1.9,
        size,
        vx,
        vz,
        rise,
      });
      next = (next + 1) % count;
    },
    step: dt => {
      live = 0;
      for (const puff of puffs)
        if (puff.age < puff.life) {
          puff.age += dt;
          live++;
        }
      mesh.visible = live > 0;
      if (live) write();
      return live > 0;
    },
    clear: () => {
      for (const puff of puffs) puff.age = puff.life;
      mesh.visible = false;
    },
    dispose: () => {
      mesh.removeFromParent();
      mesh.traverse(item => item.dispose?.());
      geometry.dispose();
      material.dispose();
    },
  };
};
