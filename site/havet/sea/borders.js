import { PLACE_TEXT, RADIO } from '../game/lines.js';
import { SEA, distance } from '../game/places.js';
import { findPlace, isFound } from '../game/state.js';

const INSIDE = 9;
const SEEN = 44;

export const createBorders = voyage => {
  const { at, hud, radio, sound, places, goal } = voyage;
  let rest = 0;

  return {
    keepInside(dt) {
      const out = Math.max(SEA.west - at.x, at.x - SEA.east, SEA.north - at.z, at.z - SEA.south);
      const over = out + INSIDE;
      rest -= dt;
      if (over <= 0) return;
      const x = Math.min(SEA.east - INSIDE, Math.max(SEA.west + INSIDE, at.x));
      const z = Math.min(SEA.south - INSIDE, Math.max(SEA.north + INSIDE, at.z));
      const back = Math.min(1, dt * 1.6);
      at.speed *= Math.exp(-over * 1.32 * dt);
      at.x += (x - at.x) * back;
      at.z += (z - at.z) * back;
      if (rest > 0) return;
      rest = 24;
      radio.say(RADIO.edge);
      hud.name(RADIO.edgeSign);
    },
    discover() {
      for (const place of places.values()) {
        if (place.id === 'seks' || isFound(place.id)) continue;
        if (distance(place, at) > place.shore + SEEN) continue;
        const cheese = findPlace(place.id);
        sound.play('place');
        hud.name(place.name, PLACE_TEXT[place.id].sub, cheese);
        if (cheese) voyage.cheer(cheese);
        if (place.id === 'ukendt') radio.say(RADIO.unknown);
        if (goal.course?.id === place.id && place.kind !== 'land') goal.setCourse(null);
      }
    },
  };
};
