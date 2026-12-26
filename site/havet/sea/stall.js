import { buildPlace } from '../models/places/index.js';
import { distance } from '../game/places.js';
import { ease } from './easing.js';
import { angleTo } from './motion.js';

export const createStall = ({ ocean }) => {
  const model = buildPlace('kiosk');
  const at = { x: 150, z: -90, heading: 0 };
  const obstacle = { ax: 9999, az: 9999, bx: 9999, bz: 9999, radius: 2.6 };
  let open = false;
  let turn = Math.random() * 6;
  let away = 999;
  ocean.scene.add(model.group);
  model.group.visible = false;
  ocean.motion.obstacles.push(obstacle);
  return {
    at,
    get near() {
      return open && away < 15;
    },
    setOpen(on) {
      open = on;
    },
    put(spot) {
      at.x = spot.x;
      at.z = spot.z;
    },
    update(dt, time) {
      model.group.visible = open;
      if (!open) return;
      away = distance(at, ocean.at);
      if (ocean.shore.at(at.x - Math.sin(turn) * 14, at.z - Math.cos(turn) * 14) < 12)
        turn += dt * 0.6;
      turn += Math.sin(time * 0.07) * dt * 0.05;
      const pace = away < 24 ? 0 : 1.1;
      at.x -= Math.sin(turn) * pace * dt;
      at.z -= Math.cos(turn) * pace * dt;
      const face = Math.atan2(ocean.at.x - at.x, ocean.at.z - at.z);
      const wanted = away < 40 ? face : turn + Math.PI / 2;
      at.heading += angleTo(at.heading, wanted) * ease(dt, 0.9);
      Object.assign(obstacle, { ax: at.x, az: at.z, bx: at.x, bz: at.z });
      model.group.position.set(at.x, ocean.height(at.x, at.z), at.z);
      model.group.rotation.y = at.heading;
      if (away < 300) model.update(time, dt);
    },
  };
};
