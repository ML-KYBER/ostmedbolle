import { THREE, createModel } from '../kit.js';
import { bender } from './bend.js';
import { createPoses } from './poses.js';

export const createSwimmer = ({
  length,
  poses,
  from,
  to,
  pivot = 0,
  up = 'y',
  steps = 24,
  build,
  motion,
  anchors,
  extra,
}) => {
  const model = createModel();
  build(model);
  const group = new THREE.Group();
  const inner = model.build();
  const { weights, names, pose } = createPoses(poses);
  const bend = bender(inner, { along: 'z', up, from, to, pivot, steps });
  const frame = { pitch: 0, roll: 0, lift: 0, angle: () => 0, drift: null };
  const move = motion(weights, frame);
  const spot = { x: 0, y: 0 };
  const more = extra?.(weights) ?? null;
  group.add(inner);
  if (more) group.add(more.group);
  const update = t => {
    frame.pitch = frame.roll = frame.lift = 0;
    move(t);
    bend(frame.angle, frame.drift);
    let y = 0;
    let z = 0;
    const c = Math.cos(frame.pitch);
    const s = Math.sin(frame.pitch);
    for (const name of names) {
      const [where, height, along] = anchors[name];
      bend.reach(where, spot);
      const high = up === 'y' ? spot.y : 0;
      y += weights[name] * (height - (high * c - spot.x * s));
      z += weights[name] * (along - (high * s + spot.x * c));
    }
    inner.rotation.set(frame.pitch, 0, frame.roll);
    inner.position.set(0, y + frame.lift, z);
    more?.update(t);
  };
  update(0);
  return { group, length, pose, update, parts: { body: inner, ...more?.parts } };
};
