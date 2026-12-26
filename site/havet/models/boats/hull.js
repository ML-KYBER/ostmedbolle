import { THREE, ball } from '../kit.js';
import { loft } from '../shared/loft.js';

const rib = ({ length, beam, rim, deep, round = 0.72 }, along, options) => {
  const { columns, scale, lift, reach } = options;
  return Array.from({ length: columns + 1 }, (_, i) => {
    const angle = (Math.PI * i) / columns;
    const cos = Math.cos(angle);
    const sin = Math.max(0, Math.sin(angle));
    return [
      beam(along) * Math.sign(cos) * Math.pow(Math.abs(cos), round) * scale,
      rim(along) - deep(along) * Math.pow(sin, 0.8) * scale + lift * sin,
      along * length * reach,
    ];
  });
};

export const shell = (
  profile,
  { rows = 18, columns = 10, scale = 1, lift = 0, inward = false, caps = false, reach = 1 } = {},
) =>
  loft(
    Array.from({ length: rows + 1 }, (_, i) =>
      rib(profile, -1 + (2 * i) / rows, { columns, scale, lift, reach }),
    ),
    { closed: false, inward, caps },
  );

export const band =
  ({ length, rim, deep }, tones) =>
  (x, y, z, nx, ny, nz) => {
    const along = Math.min(1, Math.max(-1, z / length));
    const share = (rim(along) - y) / deep(along);
    return tones(share, y, nz);
  };

export const edgeOf = ({ length, beam, rim }) => {
  const at = turn => {
    const along = -Math.cos(turn * Math.PI * 2);
    return [(turn < 0.5 ? 1 : -1) * beam(along), rim(along), along * length];
  };
  const fine = 480;
  const run = [0];
  for (let i = 1; i <= fine; i++) {
    const a = at((i - 1) / fine);
    const b = at(i / fine);
    run.push(run[i - 1] + Math.hypot(b[0] - a[0], b[2] - a[2]));
  }
  const spot = part => {
    const want = (((part % 1) + 1) % 1) * run[fine];
    let i = 1;
    while (i < fine && run[i] < want) i++;
    return at((i - 1 + (want - run[i - 1]) / (run[i] - run[i - 1] || 1)) / fine);
  };
  return part => {
    const here = spot(part);
    const before = spot(part - 0.006);
    const after = spot(part + 0.006);
    const dx = after[0] - before[0];
    const dz = after[2] - before[2];
    const size = Math.hypot(dx, dz) || 1;
    return { at: here, out: [dz / size, -dx / size], along: here[2] / length };
  };
};

export const spread = (profile, { steps = 70, drips, thick = 0.08, inside = 0.09 }) => {
  const edge = edgeOf(profile);
  return loft(
    Array.from({ length: steps }, (_, i) => {
      const part = i / steps;
      const {
        at: [x, y, z],
        out: [outX, outZ],
        along,
      } = edge(part);
      const fall = Math.min(drips(part), profile.deep(along) * 0.62);
      const slack = Math.min(drips((part * 3 + 0.31) % 1), 0.16);
      return [
        [-0.1, -slack],
        [-inside, thick * 0.4],
        [-0.02, thick],
        [0.07, thick * 0.6],
        [0.095, -fall * 0.4],
        [0.06, -fall],
      ].map(([out, up]) => [x + outX * out, y + up, z + outZ * out]);
    }),
    { loop: true },
  );
};

const hullSpot = ({ length, beam, rim, deep, round = 0.72 }, along, angle) => {
  const point = (where, turn) => {
    const cos = Math.cos(turn);
    const sin = Math.sin(turn);
    return new THREE.Vector3(
      beam(where) * Math.sign(cos) * Math.pow(Math.abs(cos), round),
      rim(where) - deep(where) * Math.pow(sin, 0.8),
      where * length,
    );
  };
  const at = point(along, angle);
  const normal = point(along + 0.01, angle)
    .sub(at)
    .cross(point(along, angle + 0.02).sub(at))
    .normalize();
  if (normal.x * at.x < 0) normal.negate();
  return { at: at.toArray(), normal };
};

export const scatter = (profile, count, seed = 0) =>
  Array.from({ length: count }, (_, i) => {
    const side = i % 2;
    const share = (i * 0.755 + seed) % 1;
    const depth = 0.3 + 0.62 * ((i * 0.57 + seed) % 1);
    return hullSpot(profile, -0.86 + 1.74 * share, side ? depth : Math.PI - depth);
  });

export const seed = (size = 1) => {
  const shape = ball(0.05 * size, 5, 3);
  shape.scale(1.25, 0.75, 0.5);
  return shape;
};
