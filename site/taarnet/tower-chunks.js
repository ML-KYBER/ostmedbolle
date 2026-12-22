import * as THREE from '../assets/three/three.module.min.js';
import { createBuilder, paint } from './mesh-builder.js';
import { NICHES_PER_TURN } from './tower-layout.js';

export const createChunks = () => {
  const turns = new Map();

  const at = slot => {
    const turn = Math.floor(slot / NICHES_PER_TURN);
    if (!turns.has(turn))
      turns.set(turn, {
        lit: createBuilder(),
        wall: createBuilder(),
        flat: createBuilder(),
        glow: createBuilder(),
      });
    return turns.get(turn);
  };

  const build = materials => {
    const group = new THREE.Group(),
      glows = [],
      geometries = [];
    for (const [turn, builders] of turns)
      for (const kind of ['lit', 'wall', 'flat', 'glow']) {
        if (builders[kind].empty) continue;
        const geometry = builders[kind].build(),
          mesh = new THREE.Mesh(geometry, materials[kind]);
        mesh.name = `${kind}-${turn}`;
        geometries.push(geometry);
        if (kind === 'glow') {
          mesh.renderOrder = 3;
          glows.push(mesh);
        }
        group.add(mesh);
      }
    return {
      group,
      setNight: night => {
        geometries.forEach(geometry => paint(geometry, night));
        glows.forEach(mesh => (mesh.visible = night));
      },
      dispose: () => geometries.forEach(geometry => geometry.dispose()),
    };
  };

  return { at, build };
};
