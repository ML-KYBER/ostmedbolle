import * as THREE from '../../assets/three/three.module.min.js';
import { buildAnimal } from '../models/animals/index.js';
import { ease } from './easing.js';
import { angleTo } from './motion.js';

const PACE = { dive: 17, sit: 12 };
const PLAIN_PACE = 11.5;
const UP = new THREE.Vector3(0, 1, 0);
const LOOKS_ASIDE = 0.4;
/** He leans with the mast, but less, as the one in the boat does. */
const LEAN = 0.75;

export const createGull = ({ ocean, sound }) => {
  const { boat } = ocean;
  const bird = buildAnimal('maage');
  const leaning = new THREE.Quaternion();
  const mast = new THREE.Vector3();
  const mastWas = new THREE.Vector3();
  const carried = new THREE.Vector3();
  const at = { x: 0, y: 8, z: 0, heading: 0, bank: 0 };
  const want = { x: 0, y: 8, z: 0 };
  let mode = 'follow';
  let target = null;
  let age = 0;
  let rest = 0;
  let sit = 0;
  let phase = 0;
  let boatWas = null;
  bird.group.scale.setScalar(1.35);
  ocean.scene.add(bird.group);

  const set = (next, spot = null) => {
    mode = next;
    target = spot;
    age = 0;
    boatWas = null;
    carried.set(0, 0, 0);
  };

  /** On his way to the mast and on top of it, he moves with it. */
  const goAlong = () => {
    const { heading } = ocean.at;
    boat.parts.perch.getWorldPosition(mast);
    if (boatWas !== null) {
      carried.subVectors(mast, mastWas);
      at.x += carried.x;
      at.y += carried.y;
      at.z += carried.z;
      at.heading += angleTo(boatWas, heading);
    }
    mastWas.copy(mast);
    boatWas = heading;
  };

  const plans = {
    follow() {
      const ship = ocean.at;
      const turn = ship.heading + 0.78 + Math.sin(phase * 0.23) * 0.38;
      const away = 9 + Math.sin(phase * 0.37) * 3.5;
      want.x = ship.x - Math.sin(turn) * away;
      want.z = ship.z - Math.cos(turn) * away;
      want.y = 6.4 + Math.sin(phase * 0.5) * 1.5;
      if (age > 11 && ship.speed < 8.4) set('sit');
    },
    sit() {
      goAlong();
      want.x = mast.x;
      want.y = mast.y;
      want.z = mast.z;
      if (age > 16 + (phase % 9)) set('follow');
    },
    show() {
      const ship = ocean.at;
      const dx = target.x - ship.x;
      const dz = target.z - ship.z;
      const far = Math.hypot(dx, dz) || 1;
      const reach = Math.min(far, 8 + 26 * Math.abs(Math.sin(age * 0.55)));
      want.x = ship.x + (dx / far) * reach;
      want.z = ship.z + (dz / far) * reach;
      want.y = 5.2 + Math.sin(age * 1.8) * 0.8;
      if (rest <= 0) {
        rest = 1.7;
        sound.play('gull');
      }
      if (age > 12) set('follow');
    },
    circle() {
      const turn = phase * 1.5;
      const wide = target.radius ?? 5;
      want.x = target.x + Math.cos(turn) * wide;
      want.z = target.z + Math.sin(turn) * wide;
      want.y = (target.height ?? 5) + Math.sin(phase * 1.1) * 0.7;
    },
    dive() {
      want.x = target.x;
      want.y = target.y ?? 1;
      want.z = target.z;
      if (away() < 1) {
        const then = target.then;
        set('follow');
        then?.();
      }
    },
    leave() {
      const turn = target.heading;
      want.x = at.x - Math.sin(turn) * 30;
      want.z = at.z - Math.cos(turn) * 30;
      want.y = 6 + age * 5;
    },
  };

  const away = () => Math.hypot(want.x - at.x, want.y - at.y, want.z - at.z);

  const settle = dt => {
    const share = ease(dt, 0.15);
    sit += (1 - sit) * ease(dt, 0.2);
    at.x += (want.x - at.x) * share;
    at.y += (want.y - at.y) * share;
    at.z += (want.z - at.z) * share;
    at.heading += angleTo(at.heading, ocean.at.heading + LOOKS_ASIDE) * ease(dt, 0.4);
    at.bank *= 1 - ease(dt, 0.2);
  };

  const fly = dt => {
    const dx = want.x - at.x;
    const dy = want.y - at.y;
    const dz = want.z - at.z;
    const pace = PACE[mode] ?? PLAIN_PACE;
    const reach = Math.min(1, (pace * dt) / Math.max(0.001, away()));
    const share = Math.min(reach, ease(dt, 0.42));
    sit += (0 - sit) * ease(dt, 0.25);
    at.x += dx * share;
    at.z += dz * share;
    at.y += dy * share;
    const goesX = dx * share + carried.x;
    const goesZ = dz * share + carried.z;
    if (Math.hypot(goesX, goesZ) <= dt) return;
    const turn = angleTo(at.heading, Math.atan2(-goesX, -goesZ));
    at.heading += turn * ease(dt, 0.28);
    at.bank += (Math.max(-0.7, Math.min(0.7, turn * 0.9)) - at.bank) * ease(dt, 0.3);
  };

  const place = () => {
    const { position, rotation, quaternion } = bird.group;
    position.set(at.x, at.y, at.z);
    rotation.set(0, at.heading, at.bank, 'YXZ');
    if (sit < 0.01) return;
    leaning.setFromAxisAngle(UP, at.heading - ocean.at.heading);
    leaning.premultiply(boat.group.quaternion);
    quaternion.slerp(leaning, sit * LEAN);
  };

  return {
    at,
    get mode() {
      return mode;
    },
    follow: () => set('follow'),
    perch: () => set('sit'),
    show: spot => set('show', spot),
    circle(spot) {
      if (mode === 'circle' && target === spot) return;
      set('circle', spot);
    },
    dive: (spot, then) => set('dive', { ...spot, then }),
    leave: heading => set('leave', { heading }),
    jumpTo(x, y, z) {
      Object.assign(at, { x, y, z });
    },
    update(dt, time) {
      age += dt;
      phase += dt;
      rest -= dt;
      plans[mode]();
      if (mode === 'sit' && away() < 0.5) settle(dt);
      else fly(dt);
      place();
      bird.pose(sit > 0.5 ? 'sit' : 'fly', sit > 0.5 ? sit : 1);
      bird.update(time, dt);
    },
  };
};
