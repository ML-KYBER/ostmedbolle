import { smoothstep } from '../../../assets/js/core/easing.js';
import { THREE } from '../kit.js';
import { interpolate } from '../shared/curves.js';
import { buildFeet, buildFolded, buildNeck, buildTorso, buildWings } from './bird-parts.js';
import { createPoses } from './poses.js';

const neckAngleOf = (bends, reach, weights, flight) => {
  const calm = Object.keys(bends).filter(name => name !== 'flyv');
  return z => {
    const share = z / reach;
    let turn = weights.flyv * interpolate(bends.flyv, share);
    for (const name of calm) turn += (weights[name] ?? 0) * interpolate(bends[name], share);
    return turn + 0.05 * Math.sin(flight.time * 1.1 + share) * share * (1 - weights.flyv);
  };
};

const wingBeatOf = ({ wing, beat, span }, weights, flight) => {
  const { speed, inner, outer, dihedral = 0.05, soar = 0 } = beat;
  const angle = x => {
    const power = soar ? 0.25 + 0.75 * smoothstep(0.35, 0.8, Math.sin(flight.time * soar)) : 1;
    const joint = smoothstep(wing.wrist - 0.06 * span, wing.wrist + 0.1 * span, x);
    const first = dihedral + inner * power * Math.sin(flight.time * speed);
    const second = first * 0.55 + outer * power * Math.sin(flight.time * speed - 1.15) - 0.06;
    const dry = 0.16 - 0.75 * joint + 0.03 * Math.sin(flight.time * 9);
    const drying = weights.toer ?? 0;
    return (first + (second - first) * joint) * (1 - drying) + dry * drying;
  };
  const drift = x => {
    const joint = smoothstep(wing.wrist, span, x);
    return (
      (1 - flight.open) * (x - wing.root) * 0.9 +
      0.05 * joint * Math.cos(flight.time * speed) * weights.flyv
    );
  };
  return { angle, drift };
};

export const createBird = spec => {
  const {
    length,
    poses = ['svoem', 'flyv', 'sid'],
    torso,
    neck,
    wing,
    fold,
    feet,
    low,
    pitch = {},
    beat,
  } = spec;
  const { weights, pose } = createPoses(poses);
  const group = new THREE.Group();
  const inner = new THREE.Group();
  const trunk = buildTorso(torso);
  const throat = buildNeck(neck);
  const wings = buildWings(wing);
  const shut = buildFolded(fold);
  const legs = buildFeet(feet);
  inner.add(trunk, throat.group, wings.group, shut);
  group.add(inner, legs);

  const flight = { time: 0, open: 0 };
  const neckAngle = neckAngleOf(neck.bend, throat.reach, weights, flight);
  const wingBeat = wingBeatOf({ wing, beat, span: wings.span }, weights, flight);

  const update = t => {
    flight.time = t;
    const drying = weights.toer ?? 0;
    const sit = (weights.sid ?? 0) + drying;
    const afloat = weights.svoem ?? 0;
    const air = weights.flyv;
    const lean =
      (pitch.sid ?? 0) * (weights.sid ?? 0) +
      (pitch.toer ?? 0) * drying +
      (pitch.svoem ?? 0) * afloat;
    flight.open = Math.min(1, air + drying);
    inner.rotation.x = lean + 0.05 * afloat * Math.sin(t * 1.7);
    inner.position.y =
      afloat * (low + 0.015 * Math.sin(t * 2.1)) +
      sit * (feet.height + (feet.lift ?? 0)) -
      air * beat.inner * 0.12 * wings.span * Math.sin(t * beat.speed);
    throat.bend(neckAngle);
    shut.visible = flight.open < 0.5;
    wings.group.visible = flight.open > 0.12;
    if (wings.group.visible) wings.bend(wingBeat.angle, wingBeat.drift, 0.25 + 0.75 * flight.open);
    legs.visible = sit > 0.5;
  };
  update(0);
  return { group, length, pose, update, parts: { body: inner, wings: wings.group } };
};
