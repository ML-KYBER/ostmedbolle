import { THREE, glow } from '../kit.js';
import { buildKnife, buildSixes, flagSpots, sackSpots } from './cargo.js';
import { createLantern } from './lantern.js';
import { FLOOR, MAST } from './trim.js';
import { START, createWardrobe } from './wardrobe.js';

const FULL_SAIL = 6;

const createParts = () => {
  const group = new THREE.Group();
  const rig = new THREE.Group();
  const rudder = new THREE.Group();
  const vane = new THREE.Group();
  const [seat, perch, bow, stern] = Array.from({ length: 4 }, () => new THREE.Object3D());
  const lantern = createLantern();
  const starlight = glow(2.6, '#8fa4ff', 0.5);
  const knife = buildKnife();
  const sixes = buildSixes();

  seat.position.set(0, FLOOR, 0.78);
  perch.position.set(0, MAST.top + 0.12, MAST.z);
  vane.position.set(0, MAST.top - 0.28, MAST.z);
  vane.rotation.order = 'YXZ';
  starlight.position.set(-0.6, 1, 0.1);
  knife.rotation.set(0.3, 0.7, -0.24, 'YXZ');
  rudder.add(knife);
  rig.add(starlight);
  group.add(rig, rudder, vane, seat, perch, bow, stern, lantern.swing, lantern.light, ...sixes);
  return { group, rig, rudder, vane, seat, perch, bow, stern, lantern, starlight, sixes };
};

const createMotion = ({ rig, rudder, vane, lantern, sixes }, mounted) => {
  let fill = 0.4;
  return (time, dt, live) => {
    const speed = live?.speed ?? 0;
    const lean = live?.lean ?? 0;
    const goal = live?.goal;
    const wind = Math.min(1, speed / FULL_SAIL + (live?.surf ?? 0) * 0.4);
    fill += (wind - fill) * Math.min(1, dt * 2.4);
    mounted.sail.update(time, fill);
    mounted.pennant.update(time, fill);
    rig.rotation.y = 0.5 - 0.12 * fill + lean * 0.1 + Math.sin(time * 1.3) * 0.03;
    rudder.rotation.y += (lean * 0.7 - rudder.rotation.y) * Math.min(1, dt * 7);
    const aim = Math.PI / 2 + (Number.isFinite(goal) ? goal : 2.5 + Math.sin(time * 0.7) * 0.2);
    const off = Math.atan2(Math.sin(aim - vane.rotation.y), Math.cos(aim - vane.rotation.y));
    vane.rotation.y += off * Math.min(1, dt * 5);
    lantern.update(time, lean, fill);
    for (let i = 0; i < sixes.length; i++) sixes[i].rotation.y = Math.sin(time * 1.7 + i) * 0.3;
  };
};

export const buildBoat = () => {
  const parts = createParts();
  const { group, rig, rudder, vane, seat, perch, bow, stern, lantern, sixes } = parts;
  const { mounted, dress } = createWardrobe(parts);

  dress(START);
  vane.scale.setScalar(1.25);
  vane.rotation.set(0.45, Math.PI / 2, 0.22);

  return {
    group,
    dress,
    parts: {
      seat,
      perch,
      pennant: vane,
      deck: sackSpots(),
      flags: flagSpots,
      six: (i, on = true) => (sixes[i].visible = on),
      bow,
      stern,
      rig,
      rudder,
      lantern: lantern.swing,
    },
    update: createMotion(parts, mounted),
  };
};
