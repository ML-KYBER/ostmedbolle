import { THREE } from '../kit.js';

const AXIS = { x: 0, y: 1, z: 2 };

// Each vertex remembers which slice of the spine it sits in, and how far into it.
const skinOf = ({ geometry }, { lengthAxis, from, gap, steps, mirror }) => {
  const at = geometry.attributes.position,
    facing = geometry.attributes.normal,
    still = at.array.slice(),
    cell = new Uint8Array(at.count),
    share = new Float32Array(at.count);
  for (let i = 0; i < at.count; i++) {
    const along = still[i * 3 + lengthAxis],
      spot = ((mirror ? Math.abs(along) : along) - from) / gap;
    cell[i] = Math.min(steps - 1, Math.max(0, Math.floor(spot)));
    share[i] = spot - cell[i];
  }
  at.setUsage(THREE.DynamicDrawUsage);
  facing.setUsage(THREE.DynamicDrawUsage);
  geometry.computeBoundingSphere();
  geometry.boundingSphere.radius *= 1.6;
  return { at, facing, still, rest: facing.array.slice(), cell, share };
};

const createSpine = ({ from, to, pivot, steps }) => {
  const gap = (to - from) / steps,
    count = steps + 1,
    [turn, run, rise, drift, sines, cosines] = Array.from(
      { length: 6 },
      () => new Float32Array(count),
    ),
    middle = Math.min(steps, Math.max(0, Math.round((pivot - from) / gap)));
  return { from, gap, steps, count, middle, turn, run, rise, drift, sines, cosines };
};

const curve = (spine, angleAt, driftAt, spread) => {
  const { from, gap, steps, count, middle, turn, run, rise, drift, sines, cosines } = spine;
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
};

const wrap = (skin, spine, { lengthAxis, upAxis, sideAxis, mirror }) => {
  const { at, facing, still, rest, cell, share } = skin,
    { run, rise, drift, sines, cosines } = spine,
    out = at.array,
    turned = facing.array;
  for (let i = 0, j = 0; i < cell.length; i++, j += 3) {
    const k = cell[i],
      f = share[i],
      side = mirror && still[j + lengthAxis] < 0 ? -1 : 1,
      sin = sines[k] + (sines[k + 1] - sines[k]) * f,
      cos = cosines[k] + (cosines[k + 1] - cosines[k]) * f,
      high = still[j + upAxis],
      normalAlong = rest[j + lengthAxis] * side,
      normalUp = rest[j + upAxis];
    out[j + lengthAxis] = side * (run[k] + (run[k + 1] - run[k]) * f - high * sin);
    out[j + upAxis] = rise[k] + (rise[k + 1] - rise[k]) * f + high * cos;
    out[j + sideAxis] = still[j + sideAxis] + drift[k] + (drift[k + 1] - drift[k]) * f;
    turned[j + lengthAxis] = side * (normalAlong * cos - normalUp * sin);
    turned[j + upAxis] = normalAlong * sin + normalUp * cos;
  }
  at.needsUpdate = facing.needsUpdate = true;
};

export const bender = (
  group,
  { along = 'z', up = 'y', from, to, pivot = from, steps = 24, mirror = false },
) => {
  const lengthAxis = AXIS[along],
    upAxis = AXIS[up],
    axes = { lengthAxis, upAxis, sideAxis: 3 - lengthAxis - upAxis, mirror },
    spine = createSpine({ from, to, pivot, steps }),
    skins = group.children.map(mesh =>
      skinOf(mesh, { lengthAxis, from, gap: spine.gap, steps, mirror }),
    );

  const bend = (angleAt, driftAt = null, spread = 1) => {
    curve(spine, angleAt, driftAt, spread);
    for (const skin of skins) wrap(skin, spine, axes);
  };
  bend.reach = (where, out) => {
    const spot = (where - from) / spine.gap,
      k = Math.min(steps - 1, Math.max(0, Math.floor(spot))),
      f = spot - k;
    out.x = spine.run[k] + (spine.run[k + 1] - spine.run[k]) * f;
    out.y = spine.rise[k] + (spine.rise[k + 1] - spine.rise[k]) * f;
    return out;
  };
  return bend;
};
