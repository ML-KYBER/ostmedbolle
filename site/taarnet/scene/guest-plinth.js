import * as THREE from '../../assets/three/three.module.min.js';
import { createBuilder, lathe, paint } from './mesh-builder.js';
import { nicheBun } from '../buns/niche-bun.js';
import { TONES } from './tones.js';
import { CORE_RADIUS, polar } from './measures.js';

const HEIGHT = 0.5;
const OUT = 0.26;
const PROFILE = [
  [0.2, 0],
  [0.2, 0.06],
  [0.13, 0.1],
  [0.13, HEIGHT - 0.08],
  [0.22, HEIGHT - 0.04],
  [0.22, HEIGHT],
  [0, HEIGHT],
];

export const guestSlot = (tower, layout, total) => {
  const ahead = tower.niches.find(niche => niche.total >= total);
  return (ahead ? layout.slotOf(ahead.index) : layout.topSlot - 1) - 0.5;
};

export const guestPlinth = (sculpture, layout, slot, materials) => {
  const { angle, y } = layout.at(slot),
    lit = createBuilder(),
    hull = createBuilder(),
    bun = nicheBun(sculpture),
    group = new THREE.Group();
  lathe(lit, vector => vector, PROFILE, 12, TONES.woodLight, hull);
  const geometries = [hull.build(), lit.build()];
  group.name = 'gaest';
  group.add(
    new THREE.Mesh(geometries[0], materials.ink),
    new THREE.Mesh(geometries[1], materials.lit),
    bun,
  );
  bun.position.y = HEIGHT;
  group.position.fromArray(polar(CORE_RADIUS + OUT, angle, y));
  group.rotation.y = angle;
  return {
    group,
    setNight: night => geometries.forEach(geometry => paint(geometry, night)),
    dispose: () => group.traverse(item => item.geometry?.dispose()),
  };
};
