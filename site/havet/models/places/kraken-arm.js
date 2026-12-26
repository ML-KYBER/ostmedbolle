import { ball, createModel, lathe, materials, rod } from '../kit.js';
import { pairs } from './shapes.js';

const LONG = 11.6;
const STEPS = 28;

const thick = s =>
  0.17 + 0.92 * Math.pow(1 - s / LONG, 0.8) + 0.35 * Math.pow(Math.max(0, 1 - s / 2), 2);

const skin = materials.lit.clone();
skin.flatShading = true;

const cheeseSide = (x, y, z, nx) => {
  if (nx > 0.55) return '#ffd27a';
  return nx < -0.6 ? '#ee9d2f' : '#ffb43f';
};

const straight = seed => {
  const model = createModel();
  const profile = [];
  for (let i = 0; i <= 13; i++) {
    const s = (i / 13) * (LONG - 0.35);
    profile.push([thick(s) * (1 + 0.05 * Math.sin(i * 2.3 + seed)), s]);
  }
  profile.push([0.26, LONG - 0.2], [0.2, LONG + 0.05], [0, LONG + 0.14]);
  model.add(lathe(profile, 8), cheeseSide, { line: 2.6 });
  for (let i = 0; i < 7; i++) {
    const s = 1.6 + i * 1.32;
    const size = thick(s) * 0.46;
    model.add(rod(size, size, 0.1, 8).rotateZ(Math.PI / 2), '#c97a12', {
      at: [thick(s) * 0.97, s, (i % 2 ? 0.34 : -0.34) * thick(s)],
      line: 1.6,
    });
  }
  for (let i = 0; i < 5; i++) {
    const s = 1.9 + i * 1.75;
    const angle = 1.35 + ((i * 2.1 + seed) % 3.6);
    const size = 0.16 + 0.24 * thick(s);
    model.add(lathe(pairs([0, -1.5, 0.42, -1.15, 0.5, -0.8, 0.3, 0.2, 0, 0.9]), 6), '#ffd27a', {
      at: [Math.cos(angle) * thick(s) * 0.92, s, Math.sin(angle) * thick(s) * 0.92],
      scale: size,
      line: 1.6,
    });
  }
  model.add(ball(0.13, 6, 4), '#dd8a25', { at: [0.17, LONG - 0.35, 0.1], line: 0 });
  return model.build();
};

const wrap = ({ position, normal, inked, rest, way }, frames) => {
  const spots = position.array;
  const ways = normal.array;
  for (let i = 0; i < rest.length; i += 3) {
    const s = Math.min(STEPS - 0.001, Math.max(0, (rest[i + 1] / LONG) * STEPS));
    const at = Math.floor(s);
    const mix = s - at;
    const k = at * 4;
    const cos = frames[k + 2] + (frames[k + 6] - frames[k + 2]) * mix;
    const sin = frames[k + 3] + (frames[k + 7] - frames[k + 3]) * mix;
    const over = rest[i + 1] - Math.min(LONG, Math.max(0, rest[i + 1]));
    spots[i] = frames[k] + (frames[k + 4] - frames[k]) * mix + rest[i] * cos + over * sin;
    spots[i + 1] =
      frames[k + 1] + (frames[k + 5] - frames[k + 1]) * mix - rest[i] * sin + over * cos;
    spots[i + 2] = rest[i + 2];
    if (inked) {
      ways[i] = way[i] * cos + way[i + 1] * sin;
      ways[i + 1] = way[i + 1] * cos - way[i] * sin;
    }
  }
  position.needsUpdate = true;
  if (inked) normal.needsUpdate = true;
};

const bend = (frames, now, sway, t) => {
  let x = 0;
  let y = 0;
  const step = LONG / STEPS;
  for (let i = 0; i <= STEPS; i++) {
    const part = i / STEPS;
    const angle =
      now.sweep * Math.min(1, part * 2.4) * (0.55 + 0.45 * part) +
      now.curl * Math.pow(part, 1.9) +
      0.1 * Math.sin(t * 1.1 + sway + part * 3.4) +
      0.16 * part * Math.sin(t * 1.7 + sway * 2 + part * 5);
    frames[i * 4] = x;
    frames[i * 4 + 1] = y;
    frames[i * 4 + 2] = Math.cos(angle);
    frames[i * 4 + 3] = Math.sin(angle);
    x += Math.sin(angle) * step;
    y += Math.cos(angle) * step;
  }
};

export const buildArm = number => {
  const group = straight(number * 1.7);
  const now = { x: 0, z: 0, rise: 0, sweep: 0, curl: 0, turn: 0 };
  const frames = new Float32Array((STEPS + 1) * 4);
  const bodies = group.children.map(mesh => {
    mesh.frustumCulled = false;
    if (mesh.material === materials.lit) mesh.material = skin;
    const { position, normal } = mesh.geometry.attributes;
    return {
      position,
      normal,
      inked: mesh.material === materials.ink,
      rest: position.array.slice(),
      way: normal.array.slice(),
    };
  });
  group.visible = false;

  return {
    group,
    set({
      x = now.x,
      z = now.z,
      rise = now.rise,
      sweep = now.sweep,
      curl = now.curl,
      turn = now.turn,
    }) {
      now.x = x;
      now.z = z;
      now.rise = rise;
      now.sweep = sweep;
      now.curl = curl;
      now.turn = turn;
    },
    update(t) {
      group.visible = now.rise > 0.005;
      if (!group.visible) return;
      skin.color.copy(materials.lit.color);
      group.position.set(now.x, -1 - (LONG + 0.6) * (1 - now.rise), now.z);
      group.rotation.y = now.turn;
      bend(frames, now, number * 1.9, t);
      for (let b = 0; b < bodies.length; b++) wrap(bodies[b], frames);
    },
  };
};
