import { buildPlace } from '../models/places/index.js';
import { ease } from './easing.js';
import { angleTo } from './motion.js';

const ARMS = 6;

export const createBeast = ({ ocean }) => {
  const model = buildPlace('kraken');
  const [face] = model.group.children;
  const head = { x: 0, z: 0, rise: 0, wanted: 0, mood: 'angry', turn: 0 };
  const arms = Array.from({ length: ARMS }, (_, i) => ({
    i,
    x: 0,
    z: 0,
    rise: 0,
    wanted: 0,
    sweep: 0,
    curl: 1,
    turn: 0,
    aim: { sweep: 0, curl: 1 },
    pace: 0.3,
  }));
  const patches = ocean.water.uniforms.uPatch.value;
  ocean.scene.add(model.group);
  model.group.visible = false;

  const beast = {
    head,
    arms,
    busy: false,
    faceBoat: true,
    show(spot, rise, mood = head.mood) {
      if (spot && head.rise < 0.06) Object.assign(head, { x: spot.x, z: spot.z });
      head.wanted = rise;
      head.mood = mood;
    },
    drift(spot, pace, dt) {
      const dx = spot.x - head.x;
      const dz = spot.z - head.z;
      const far = Math.hypot(dx, dz) || 1;
      const by = Math.min(far, pace * dt);
      head.x += (dx / far) * by;
      head.z += (dz / far) * by;
    },
    darken(i, x, z, radius, strength) {
      patches[i].set(x, z, radius, strength);
    },
    raise(arm, { x, z, rise = 1, sweep = 0.4, curl = 0.6, turn, pace = 0.24 }) {
      if (x !== undefined) Object.assign(arm, { x, z });
      if (turn !== undefined) arm.turn = turn;
      Object.assign(arm, { wanted: rise, pace });
      arm.aim.sweep = sweep;
      arm.aim.curl = curl;
    },
    sink(arm, pace = 0.45) {
      arm.wanted = 0;
      arm.pace = pace;
      arm.aim.curl = 1.6;
    },
    hide() {
      head.wanted = 0;
      for (const arm of arms) beast.sink(arm, 0.3);
      for (const patch of patches) patch.w = 0;
    },
    update(dt, time) {
      head.rise += (head.wanted - head.rise) * ease(dt, 0.38);
      for (const arm of arms) {
        arm.rise += (arm.wanted - arm.rise) * ease(dt, arm.pace);
        arm.sweep += (arm.aim.sweep - arm.sweep) * ease(dt, arm.pace * 1.3);
        arm.curl += (arm.aim.curl - arm.curl) * ease(dt, arm.pace * 1.6);
        model.parts.arm(arm.i, {
          x: arm.x,
          z: arm.z,
          rise: arm.rise,
          sweep: arm.sweep,
          curl: arm.curl,
          turn: arm.turn,
        });
      }
      const seen = head.rise > 0.01 || arms.some(arm => arm.rise > 0.01);
      model.group.visible = seen;
      if (!seen) return;
      face.position.x = head.x;
      face.position.z = head.z;
      if (beast.faceBoat)
        head.turn +=
          angleTo(head.turn, Math.atan2(ocean.at.x - head.x, ocean.at.z - head.z)) * ease(dt, 0.35);
      face.rotation.y = head.turn;
      model.parts.head(head.rise, head.mood);
      model.update(time, dt);
    },
  };
  return beast;
};
