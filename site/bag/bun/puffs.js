import * as THREE from '../../assets/three/three.module.min.js';
import { colour } from '../stage/toon-kit.js';
import { FLOUR_COLOUR, SMOKE_COLOUR, STEAM_COLOUR } from './colours.js';

const FAR = -999;
const TINY = 0.0001;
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

const placeWisp = (dummy, puff) => {
  const share = puff.age / puff.life;
  const isAlive = share < 1;
  const fade = isAlive ? 1 - Math.max(0, (share - 0.45) / 0.55) : 0;
  const height = puff.size * 8.5 * Math.min(1, share / 0.4);
  dummy.position.set(
    puff.x + Math.sin(puff.age * 1.8 + puff.drift) * 0.04,
    isAlive ? puff.y + puff.age * puff.rise * 0.3 : FAR,
    puff.z,
  );
  dummy.rotation.z = Math.sin(puff.age * 1.6 + puff.drift) * 0.16;
  dummy.scale.set(Math.max(TINY, height * 0.13 * fade), Math.max(TINY, height), 1);
};

const placeBall = (dummy, puff) => {
  const share = puff.age / puff.life;
  const isAlive = share < 1;
  const swell = isAlive
    ? Math.min(1, share / 0.25) * (1 - Math.max(0, (share - 0.55) / 0.45) ** 2)
    : 0;
  dummy.position.set(
    puff.x + puff.vx * puff.age + Math.sin(puff.age * 2.2 + puff.drift) * 0.07,
    isAlive ? puff.y + puff.age * puff.rise : FAR,
    puff.z + puff.vz * puff.age,
  );
  dummy.scale.setScalar(Math.max(TINY, puff.size * swell));
};

const createPuffs = ({
  kit,
  name,
  geometry,
  material,
  count,
  lined = false,
  place,
  rise,
  lifeOf,
}) => {
  const mesh = new THREE.InstancedMesh(geometry, material, count);
  if (lined) kit.outline(mesh);
  mesh.name = name;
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
  let next = 0;

  const write = () => {
    puffs.forEach((puff, i) => {
      place(dummy, puff);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
  };
  write();

  return {
    mesh,
    emit: (x, y, z, size, { vx = 0, vz = 0 } = {}) => {
      const life = lifeOf(next % 3);
      Object.assign(puffs[next], { age: 0, life, x, y, z, drift: next * 1.9, size, vx, vz, rise });
      next = (next + 1) % count;
    },
    step: dt => {
      let live = 0;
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

export const createSteam = (kit, count = 7) => {
  const puffs = createPuffs({
    kit,
    name: 'steam',
    geometry: wispGeometry(),
    material: new THREE.MeshBasicMaterial({
      color: colour(STEAM_COLOUR),
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
    count,
    place: placeWisp,
    rise: 0.5,
    lifeOf: kind => 1.9 + kind * 0.15,
  });
  let burst = -STEAM_PAUSE;
  let lastEmit = -STEAM_PAUSE;

  const emit = (...puff) => {
    const now = performance.now() / 1000;
    if (now - burst > STEAM_PAUSE) burst = now;
    if (now - burst > STEAM_WINDOW || now - lastEmit < WISP_GAP) return;
    lastEmit = now;
    puffs.emit(...puff);
  };

  return { ...puffs, emit };
};

export const createSmoke = kit =>
  createPuffs({
    kit,
    name: 'smoke',
    geometry: new THREE.SphereGeometry(1, 12, 8),
    material: kit.toon(SMOKE_COLOUR),
    count: 7,
    lined: true,
    place: placeBall,
    rise: 0.34,
    lifeOf: kind => 1.5 + kind * 0.25,
  });

export const createFlour = kit =>
  createPuffs({
    kit,
    name: 'flour',
    geometry: new THREE.SphereGeometry(1, 12, 8),
    material: kit.toon(FLOUR_COLOUR, { transparent: true, opacity: 0.8, depthWrite: false }),
    count: 10,
    place: placeBall,
    rise: 0.2,
    lifeOf: () => 0.85,
  });
