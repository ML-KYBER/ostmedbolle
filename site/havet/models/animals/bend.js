import { THREE } from '../kit.js';

const AXIS = { x: 0, y: 1, z: 2 };

export const bender = (
  group,
  { along = 'z', up = 'y', from, to, pivot = from, steps = 24, mirror = false },
) => {
  const l = AXIS[along],
    u = AXIS[up],
    w = 3 - l - u,
    gap = (to - from) / steps,
    count = steps + 1,
    [turn, run, rise, drift, sines, cosines] = Array.from(
      { length: 6 },
      () => new Float32Array(count),
    ),
    middle = Math.min(steps, Math.max(0, Math.round((pivot - from) / gap))),
    meshes = group.children.map(({ geometry }) => {
      const at = geometry.attributes.position,
        facing = geometry.attributes.normal,
        still = at.array.slice(),
        cell = new Uint8Array(at.count),
        share = new Float32Array(at.count);
      for (let i = 0; i < at.count; i++) {
        const spot = ((mirror ? Math.abs(still[i * 3 + l]) : still[i * 3 + l]) - from) / gap;
        cell[i] = Math.min(steps - 1, Math.max(0, Math.floor(spot)));
        share[i] = spot - cell[i];
      }
      at.setUsage(THREE.DynamicDrawUsage);
      facing.setUsage(THREE.DynamicDrawUsage);
      geometry.computeBoundingSphere();
      geometry.boundingSphere.radius *= 1.6;
      return { at, facing, still, rest: facing.array.slice(), cell, share };
    });

  const bend = (angleAt, driftAt = null, spread = 1) => {
    for (let k = 0; k < count; k++) {
      const where = from + k * gap;
      turn[k] = angleAt(where);
      drift[k] = driftAt ? driftAt(where) : 0;
      sines[k] = Math.sin(turn[k]);
      cosines[k] = Math.cos(turn[k]);
    }
    run[middle] = from + middle * gap;
    rise[middle] = 0;
    for (let k = middle; k < steps; k++) {
      const angle = (turn[k] + turn[k + 1]) / 2;
      run[k + 1] = run[k] + Math.cos(angle) * gap * spread;
      rise[k + 1] = rise[k] + Math.sin(angle) * gap * spread;
    }
    for (let k = middle; k > 0; k--) {
      const angle = (turn[k] + turn[k - 1]) / 2;
      run[k - 1] = run[k] - Math.cos(angle) * gap * spread;
      rise[k - 1] = rise[k] - Math.sin(angle) * gap * spread;
    }
    for (const { at, facing, still, rest, cell, share } of meshes) {
      const out = at.array,
        turned = facing.array;
      for (let i = 0, j = 0; i < cell.length; i++, j += 3) {
        const k = cell[i],
          f = share[i],
          side = mirror && still[j + l] < 0 ? -1 : 1,
          s = sines[k] + (sines[k + 1] - sines[k]) * f,
          c = cosines[k] + (cosines[k + 1] - cosines[k]) * f,
          high = still[j + u],
          nl = rest[j + l] * side,
          nu = rest[j + u];
        out[j + l] = side * (run[k] + (run[k + 1] - run[k]) * f - high * s);
        out[j + u] = rise[k] + (rise[k + 1] - rise[k]) * f + high * c;
        out[j + w] = still[j + w] + drift[k] + (drift[k + 1] - drift[k]) * f;
        turned[j + l] = side * (nl * c - nu * s);
        turned[j + u] = nl * s + nu * c;
      }
      at.needsUpdate = facing.needsUpdate = true;
    }
  };
  bend.reach = (where, out) => {
    const spot = (where - from) / gap,
      k = Math.min(steps - 1, Math.max(0, Math.floor(spot))),
      f = spot - k;
    out.x = run[k] + (run[k + 1] - run[k]) * f;
    out.y = rise[k] + (rise[k + 1] - rise[k]) * f;
    return out;
  };
  return bend;
};
