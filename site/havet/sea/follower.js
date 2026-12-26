import { distance } from '../game/places.js';
import { isDone } from '../game/state.js';
import { createCreature } from './creature.js';
import { ease } from './easing.js';

const STAY = 15;
const SPOT = { along: 7.5, side: 3.3 };

export const createFollower = ({ ocean, sound }) => {
  const seal = createCreature(ocean, 'spaettet', { scale: 1.8, range: 40, lift: 0.5 });
  let rest = 30 + Math.random() * 30;
  let age = 0;
  let side = 1;
  let up = 0;
  return {
    all: [seal],
    call() {
      rest = 0;
    },
    update(dt, time) {
      const boat = ocean.at;
      if (age <= 0 && up < 0.02) {
        seal.shown = false;
        rest -= dt;
        const open = isDone('sael') && boat.speed > 2 && ocean.shore.at(boat.x, boat.z) > 16;
        if (rest > 0 || !open) return seal.place(dt, time);
        rest = 70 + Math.random() * 50;
        age = STAY;
        side = Math.random() < 0.5 ? -1 : 1;
        sound.play('splash', { size: 0.2 });
      }
      age -= dt;
      up += ((age > 0 ? 1 : 0) - up) * ease(dt, 0.4);
      const fx = -Math.sin(boat.heading);
      const fz = -Math.cos(boat.heading);
      const off = side * (SPOT.side + Math.sin(time * 0.5) * 0.5);
      seal.x = boat.x + fx * SPOT.along - fz * off;
      seal.z = boat.z + fz * SPOT.along + fx * off;
      seal.y = ocean.height(seal.x, seal.z) + 0.12 + Math.sin(time * 1.9) * 0.06 - (1 - up) * 1.7;
      seal.heading = Math.atan2(-(boat.x - seal.x), -(boat.z - seal.z));
      seal.away = distance(seal, boat);
      seal.shown = up > 0.02;
      seal.model.pose('look', 1);
      if (Math.random() < dt * 1.6) ocean.rings.add(seal.x, seal.z, { size: 1.3, single: true });
      seal.place(dt, time);
    },
  };
};
