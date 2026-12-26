import { THREE } from '../kit.js';

const STEP = 0.02;

export const cloth = (group, push) => {
  const meshes = group.children.map(({ geometry }) => {
    const at = geometry.attributes.position;
    const facing = geometry.attributes.normal;
    at.setUsage(THREE.DynamicDrawUsage);
    facing.setUsage(THREE.DynamicDrawUsage);
    geometry.computeBoundingSphere();
    geometry.boundingSphere.radius *= 1.4;
    return { at, facing, still: at.array.slice(), rest: facing.array.slice() };
  });
  return () => {
    for (const { at, facing, still, rest } of meshes) {
      const out = at.array;
      const turned = facing.array;
      for (let i = 0; i < out.length; i += 3) {
        const x = still[i];
        const y = still[i + 1];
        const here = push(x, y);
        const nz = rest[i + 2];
        const nx = rest[i] - ((push(x + STEP, y) - here) / STEP) * nz;
        const ny = rest[i + 1] - ((push(x, y + STEP) - here) / STEP) * nz;
        const size = Math.hypot(nx, ny, nz) || 1;
        out[i + 2] = still[i + 2] + here;
        turned[i] = nx / size;
        turned[i + 1] = ny / size;
        turned[i + 2] = nz / size;
      }
      at.needsUpdate = facing.needsUpdate = true;
    }
  };
};

export const discard = group =>
  group.traverse(({ geometry, isSprite }) => !isSprite && geometry?.dispose());
