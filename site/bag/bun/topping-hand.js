import * as THREE from '../../assets/three/three.module.min.js';
import {
  BERRY_COLOUR,
  HONEY_COLOUR,
  JAM_COLOUR,
  PEPPER_COLOUR,
  SALT_COLOUR,
} from './colours.js';
import { LAYERS } from '../stage/toon-kit.js';

const CAP = { peber: 140, salt: 110 };
const JAM_DROPS = 6;
const GAP = 0.03;
const SEGMENTS = 160;

export const createToppingHand = kit => {
  const group = new THREE.Group();
  group.name = 'topping-hand';
  group.visible = false;
  const rest = { level: 0, scale: 1 };
  const items = {};
  const dummy = new THREE.Object3D();
  let id = null;

  const layered = object => {
    kit.layer(object, LAYERS.topping);
    return object;
  };

  const grainsOf = kind => {
    if (items[kind]) return items[kind];
    const geometry =
      kind === 'peber'
        ? new THREE.IcosahedronGeometry(0.024, 0)
        : new THREE.BoxGeometry(0.044, 0.044, 0.044);
    const mesh = new THREE.InstancedMesh(
      geometry,
      kit.toon(kind === 'peber' ? PEPPER_COLOUR : SALT_COLOUR),
      CAP[kind],
    );
    mesh.count = 0;
    mesh.frustumCulled = false;
    kit.track(geometry);
    group.add(layered(mesh));
    items[kind] = { mesh };
    return items[kind];
  };

  const addGrain = (kind, x, z, size = 1) => {
    const { mesh } = grainsOf(kind);
    if (mesh.count >= CAP[kind]) return false;
    const spin = (mesh.count * 2.399) % 6.28;
    dummy.position.set(x, 0.012 + size * 0.006, z);
    dummy.rotation.set(spin, spin * 2, spin * 3);
    dummy.scale.set(size, size * (kind === 'peber' ? 0.7 : 0.8), size);
    dummy.updateMatrix();
    mesh.setMatrixAt(mesh.count, dummy.matrix);
    mesh.count += 1;
    mesh.instanceMatrix.needsUpdate = true;
    return true;
  };

  const honey = () => {
    if (items.honning) return items.honning;
    const material = kit.toon(HONEY_COLOUR),
      blob = new THREE.SphereGeometry(1, 10, 8),
      tube = new THREE.Mesh(new THREE.BufferGeometry(), material),
      start = new THREE.Mesh(blob, material),
      end = new THREE.Mesh(blob, material),
      drip = new THREE.Mesh(blob, material);
    kit.track(blob);
    tube.visible = start.visible = end.visible = drip.visible = false;
    tube.frustumCulled = false;
    group.add(layered(tube), layered(start), layered(end), layered(drip));
    items.honning = { tube, start, end, drip, points: [], radius: 0.03 };
    return items.honning;
  };

  const rebuildHoney = () => {
    const item = honey(),
      { points, radius } = item;
    item.tube.geometry.dispose();
    item.tube.visible = points.length > 1;
    item.start.visible = item.end.visible = points.length > 0;
    if (!points.length) return;
    if (points.length > 1) {
      const curve = new THREE.CatmullRomCurve3(points);
      item.tube.geometry = new THREE.TubeGeometry(
        curve,
        Math.min(SEGMENTS, points.length * 3),
        radius,
        6,
      );
    }
    const first = points[0],
      last = points[points.length - 1];
    item.start.position.copy(first);
    item.start.scale.set(radius * 1.5, radius * 0.9, radius * 1.5);
    item.end.position.copy(last);
    item.end.scale.set(radius * 1.8, radius * 1.05, radius * 1.8);
  };

  const jamShape = () => {
    if (items.syltetoej) return items.syltetoej;
    const geometry = new THREE.SphereGeometry(0.3, 20, 12),
      spot = geometry.attributes.position;
    for (let i = 0; i < spot.count; i++) {
      const x = spot.getX(i),
        y = spot.getY(i),
        z = spot.getZ(i),
        lump = 1 + 0.16 * Math.sin(x * 11 + 1) * Math.sin(z * 9 + 2);
      spot.setXYZ(i, x * lump, Math.max(y, 0) * 0.42, z * lump);
    }
    geometry.computeVertexNormals();
    const berry = new THREE.SphereGeometry(0.055, 10, 8);
    kit.track(geometry, berry);
    items.syltetoej = {
      geometry,
      berry,
      material: kit.toon(JAM_COLOUR),
      fruit: kit.toon(BERRY_COLOUR),
      drops: [],
    };
    return items.syltetoej;
  };

  const addDrop = (x, z, size = 1) => {
    const item = jamShape();
    if (item.drops.length >= JAM_DROPS) {
      let near = item.drops[0],
        gap = Infinity;
      for (const drop of item.drops) {
        const away = Math.hypot(drop.position.x - x, drop.position.z - z);
        if (away < gap) {
          gap = away;
          near = drop;
        }
      }
      near.userData.size = Math.min(1.5, near.userData.size + 0.2);
      near.scale.setScalar(near.userData.size);
      return near;
    }
    const drop = new THREE.Group();
    drop.add(kit.outline(new THREE.Mesh(item.geometry, item.material)));
    const berry = new THREE.Mesh(item.berry, item.fruit);
    berry.position.set(0.04, 0.1, -0.03);
    drop.add(berry);
    drop.position.set(x, 0.002, z);
    drop.userData.size = size;
    drop.scale.setScalar(size);
    group.add(layered(drop));
    item.drops.push(drop);
    return drop;
  };

  const clear = () => {
    id = null;
    group.visible = false;
    for (const key of ['peber', 'salt']) if (items[key]) items[key].mesh.count = 0;
    if (items.honning) {
      items.honning.points.length = 0;
      items.honning.radius = 0.03;
      items.honning.drip.visible = false;
      rebuildHoney();
    }
    if (items.syltetoej) {
      for (const drop of items.syltetoej.drops) drop.removeFromParent();
      items.syltetoej.drops.length = 0;
    }
  };

  return {
    group,
    rest,
    get id() {
      return id;
    },
    get count() {
      if (id === 'peber' || id === 'salt') return items[id]?.mesh.count ?? 0;
      if (id === 'honning') return items.honning?.points.length ?? 0;
      if (id === 'syltetoej') return items.syltetoej?.drops.length ?? 0;
      return 0;
    },
    begin: kind => {
      if (id !== kind) clear();
      id = kind;
    },
    clear,
    addGrain,
    addDrop,
    honey: {
      push: (x, z) => {
        const item = honey(),
          last = item.points[item.points.length - 1];
        if (last && Math.hypot(last.x - x, last.z - z) < GAP) return false;
        item.points.push(new THREE.Vector3(x, 0.03, z));
        rebuildHoney();
        return true;
      },
      radius: value => {
        honey().radius = value;
        rebuildHoney();
      },
      drip: (amount, radius) => {
        const item = honey(),
          last = item.points[item.points.length - 1];
        item.drip.visible = Boolean(last) && amount > 0.02;
        if (!last) return;
        item.drip.position.set(last.x, 0.03, last.z + amount * 0.5);
        item.drip.scale.set(radius * 1.1, radius * 0.8, Math.max(0.001, amount));
      },
      get length() {
        return items.honning?.points.length ?? 0;
      },
    },
  };
};
