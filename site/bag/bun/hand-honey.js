import * as THREE from '../../assets/three/three.module.min.js';
import { HONEY_COLOUR } from './colours.js';

const SEGMENTS = 160;
const GAP = 0.03;
const THIN = 0.03;
const HEIGHT = 0.03;

export const createHandHoney = (kit, addToGroup) => {
  const material = kit.toon(HONEY_COLOUR);
  const blob = new THREE.SphereGeometry(1, 10, 8);
  const tube = new THREE.Mesh(new THREE.BufferGeometry(), material);
  const start = new THREE.Mesh(blob, material);
  const end = new THREE.Mesh(blob, material);
  const drip = new THREE.Mesh(blob, material);
  kit.track(blob);
  tube.visible = start.visible = end.visible = drip.visible = false;
  tube.frustumCulled = false;
  for (const mesh of [tube, start, end, drip]) addToGroup(mesh);
  const points = [];
  let radius = THIN;

  const placeBlob = (mesh, point, wide, high) => {
    mesh.position.copy(point);
    mesh.scale.set(radius * wide, radius * high, radius * wide);
  };

  const rebuild = () => {
    tube.geometry.dispose();
    tube.visible = points.length > 1;
    start.visible = end.visible = points.length > 0;
    if (!points.length) return;
    if (points.length > 1) {
      const curve = new THREE.CatmullRomCurve3(points);
      const segments = Math.min(SEGMENTS, points.length * 3);
      tube.geometry = new THREE.TubeGeometry(curve, segments, radius, 6);
    }
    placeBlob(start, points[0], 1.5, 0.9);
    placeBlob(end, points.at(-1), 1.8, 1.05);
  };

  return {
    get count() {
      return points.length;
    },
    clear: () => {
      points.length = 0;
      radius = THIN;
      drip.visible = false;
      rebuild();
    },
    push: (x, z) => {
      const last = points.at(-1);
      if (last && Math.hypot(last.x - x, last.z - z) < GAP) return false;
      points.push(new THREE.Vector3(x, HEIGHT, z));
      rebuild();
      return true;
    },
    run: (width, amount) => {
      radius = width;
      rebuild();
      const last = points.at(-1);
      drip.visible = Boolean(last) && amount > 0.02;
      if (!last) return;
      drip.position.set(last.x, HEIGHT, last.z + amount * 0.5);
      drip.scale.set(width * 1.1, width * 0.8, Math.max(0.001, amount));
    },
  };
};
