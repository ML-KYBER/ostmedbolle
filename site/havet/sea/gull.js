import { buildAnimal } from '../models/animals/index.js';
import { ease } from './easing.js';
import { angleTo } from './motion.js';

const MAST = { back: 0.55, up: 3.52 };
const PACE = { dive: 17, sit: 12 };
const PLAIN_PACE = 11.5;

export const createGull = ({ ocean, sound }) => {
  const bird = buildAnimal('maage');
  const at = { x: 0, y: 8, z: 0, heading: 0, bank: 0 };
  const want = { x: 0, y: 8, z: 0 };
  let mode = 'follow';
  let target = null;
  let age = 0;
  let rest = 0;
  let sit = 0;
  let phase = 0;
  bird.group.scale.setScalar(1.35);
  ocean.scene.add(bird.group);

  const set = (next, spot = null) => {
    mode = next;
    target = spot;
    age = 0;
  };

  const mast = () => {
    const boat = ocean.at;
    const sin = Math.sin(boat.heading);
    const cos = Math.cos(boat.heading);
    return {
      x: boat.x - sin * MAST.back,
      y: boat.y + MAST.up,
      z: boat.z - cos * MAST.back,
    };
  };

  const plans = {
    follow() {
      const boat = ocean.at;
      const turn = boat.heading + 0.78 + Math.sin(phase * 0.23) * 0.38;
      const away = 9 + Math.sin(phase * 0.37) * 3.5;
      want.x = boat.x - Math.sin(turn) * away;
      want.z = boat.z - Math.cos(turn) * away;
      want.y = 6.4 + Math.sin(phase * 0.5) * 1.5;
      if (age > 11 && boat.speed < 8.4) set('sit');
    },
    sit() {
      Object.assign(want, mast());
      if (age > 16 + (phase % 9)) set('follow');
    },
    show() {
      const boat = ocean.at;
      const dx = target.x - boat.x;
      const dz = target.z - boat.z;
      const far = Math.hypot(dx, dz) || 1;
      const reach = Math.min(far, 8 + 26 * Math.abs(Math.sin(age * 0.55)));
      want.x = boat.x + (dx / far) * reach;
      want.z = boat.z + (dz / far) * reach;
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
      if (Math.hypot(at.x - want.x, at.y - want.y, at.z - want.z) < 1) {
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

  const settle = dt => {
    sit += (1 - sit) * ease(dt, 0.2);
    Object.assign(at, mast());
    at.heading += angleTo(at.heading, ocean.at.heading + 0.4) * ease(dt, 0.4);
    at.bank *= 1 - ease(dt, 0.2);
  };

  const fly = dt => {
    const dx = want.x - at.x;
    const dy = want.y - at.y;
    const dz = want.z - at.z;
    const pace = PACE[mode] ?? PLAIN_PACE;
    const reach = Math.min(1, (pace * dt) / Math.max(0.001, Math.hypot(dx, dy, dz)));
    const share = Math.min(reach, ease(dt, 0.42));
    sit += (0 - sit) * ease(dt, 0.25);
    at.x += dx * share;
    at.z += dz * share;
    at.y += dy * share;
    if (Math.hypot(dx, dz) <= 0.4) return;
    const turn = angleTo(at.heading, Math.atan2(-dx, -dz));
    at.heading += turn * ease(dt, 0.28);
    at.bank += (Math.max(-0.7, Math.min(0.7, turn * 0.9)) - at.bank) * ease(dt, 0.3);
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
      if (mode === 'sit' && Math.hypot(want.x - at.x, want.z - at.z) < 0.5) settle(dt);
      else fly(dt);
      bird.group.position.set(at.x, at.y, at.z);
      bird.group.rotation.set(0, at.heading, at.bank, 'YXZ');
      bird.pose(sit > 0.5 ? 'sit' : 'fly', sit > 0.5 ? sit : 1);
      bird.update(time, dt);
    },
  };
};
