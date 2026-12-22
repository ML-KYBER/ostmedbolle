import { THREE, ball } from '../kit.js';
import { loft } from './forms.js';

export const shell = (
  { length, beam, rim, deep, round = 0.72 },
  { rows = 18, columns = 10, scale = 1, lift = 0, inward = false, caps = false, reach = 1 } = {},
) =>
  loft(
    Array.from({ length: rows + 1 }, (_, i) => {
      const u = -1 + (2 * i) / rows;
      return Array.from({ length: columns + 1 }, (_, j) => {
        const angle = (Math.PI * j) / columns,
          c = Math.cos(angle),
          s = Math.max(0, Math.sin(angle));
        return [
          beam(u) * Math.sign(c) * Math.pow(Math.abs(c), round) * scale,
          rim(u) - deep(u) * Math.pow(s, 0.8) * scale + lift * s,
          u * length * reach,
        ];
      });
    }),
    { closed: false, inward, caps },
  );

export const band =
  ({ length, rim, deep }, tones) =>
  (x, y, z, nx, ny, nz) => {
    const u = Math.min(1, Math.max(-1, z / length)),
      share = (rim(u) - y) / deep(u);
    return tones(share, y, nz);
  };

export const edgeOf = ({ length, beam, rim }) => {
  const at = turn => {
      const u = -Math.cos(turn * Math.PI * 2);
      return [(turn < 0.5 ? 1 : -1) * beam(u), rim(u), u * length];
    },
    fine = 480,
    run = [0];
  for (let i = 1; i <= fine; i++) {
    const a = at((i - 1) / fine),
      b = at(i / fine);
    run.push(run[i - 1] + Math.hypot(b[0] - a[0], b[2] - a[2]));
  }
  const spot = part => {
    const want = (((part % 1) + 1) % 1) * run[fine];
    let i = 1;
    while (i < fine && run[i] < want) i++;
    return at((i - 1 + (want - run[i - 1]) / (run[i] - run[i - 1] || 1)) / fine);
  };
  return part => {
    const here = spot(part),
      before = spot(part - 0.006),
      after = spot(part + 0.006),
      dx = after[0] - before[0],
      dz = after[2] - before[2],
      size = Math.hypot(dx, dz) || 1;
    return { at: here, out: [dz / size, -dx / size], u: here[2] / length };
  };
};

export const spread = (profile, { steps = 70, drips, thick = 0.08, inside = 0.09 }) => {
  const edge = edgeOf(profile);
  return loft(
    Array.from({ length: steps }, (_, i) => {
      const part = i / steps,
        {
          at: [x, y, z],
          out: [ox, oz],
          u,
        } = edge(part),
        fall = Math.min(drips(part), profile.deep(u) * 0.62),
        slack = Math.min(drips((part * 3 + 0.31) % 1), 0.16);
      return [
        [-0.1, -slack],
        [-inside, thick * 0.4],
        [-0.02, thick],
        [0.07, thick * 0.6],
        [0.095, -fall * 0.4],
        [0.06, -fall],
      ].map(([out, up]) => [x + ox * out, y + up, z + oz * out]);
    }),
    { loop: true },
  );
};

export const hullSpot = ({ length, beam, rim, deep, round = 0.72 }, u, angle) => {
  const point = (v, turn) => {
      const c = Math.cos(turn),
        s = Math.sin(turn);
      return new THREE.Vector3(
        beam(v) * Math.sign(c) * Math.pow(Math.abs(c), round),
        rim(v) - deep(v) * Math.pow(s, 0.8),
        v * length,
      );
    },
    at = point(u, angle),
    normal = point(u + 0.01, angle)
      .sub(at)
      .cross(point(u, angle + 0.02).sub(at))
      .normalize();
  if (normal.x * at.x < 0) normal.negate();
  return { at: at.toArray(), normal };
};

export const scatter = (profile, count, seed = 0) =>
  Array.from({ length: count }, (_, i) => {
    const side = i % 2,
      share = (i * 0.755 + seed) % 1,
      depth = 0.3 + 0.62 * ((i * 0.57 + seed) % 1);
    return hullSpot(profile, -0.86 + 1.74 * share, side ? depth : Math.PI - depth);
  });

export const seed = (size = 1) => {
  const shape = ball(0.05 * size, 5, 3);
  shape.scale(1.25, 0.75, 0.5);
  return shape;
};
