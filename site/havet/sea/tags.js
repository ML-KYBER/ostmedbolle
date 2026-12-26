import * as THREE from '../../assets/three/three.module.min.js';
import { byId } from '../../assets/js/core/elements.js';
import { PLACE_TEXT } from '../game/lines.js';
import { distance } from '../game/places.js';
import { isFound } from '../game/state.js';

const MARGIN = { x: 46, top: 150, bottom: 190 };

export const createTags = voyage => {
  const { ocean, hud, glasses, missions, goal, places } = voyage;
  const { camera, stage, at } = ocean;
  const spot = new THREE.Vector3();
  const pill = byId('maal');
  const talk = byId('radio');
  const talking = { left: 0, right: 0, bottom: 0 };
  const list = [];

  const measure = () => {
    const { bottom } = pill.getBoundingClientRect();
    const box = talk.getBoundingClientRect();
    if (bottom) MARGIN.top = bottom + 46;
    Object.assign(talking, { left: box.left - 50, right: box.right + 50, bottom: box.bottom + 44 });
  };

  const roof = x => (x > talking.left && x < talking.right ? talking.bottom : 0);

  const place = ({ x, y, z, text, kind, edge = false }) => {
    const { width, height } = stage.size();
    spot.set(x, y, z).applyMatrix4(camera.matrixWorldInverse);
    const behind = spot.z > -0.1;
    const side = Math.sign(spot.x) || 1;
    spot.applyMatrix4(camera.projectionMatrix);
    let px = (spot.x * 0.5 + 0.5) * width;
    let py = (0.5 - spot.y * 0.5) * height;
    const off = behind || px < MARGIN.x || px > width - MARGIN.x;
    if (off && !edge) return;
    if (!off) {
      list.push({ x: px, y: Math.max(MARGIN.top, roof(px), py), text, kind });
      return;
    }
    px = (behind ? side > 0 : px > width / 2) ? width - MARGIN.x : MARGIN.x;
    py = Math.min(height - MARGIN.bottom, Math.max(MARGIN.top + 30, height * 0.44));
    list.push({ x: px, y: py, text, kind: `${kind} ${px > width / 2 ? 'hoejre' : 'venstre'}` });
  };

  const goalSign = () => {
    const target = goal.current(at);
    const home = places.get(target.to ?? target.id);
    if (!home || target.x === null || missions.active) return;
    const far = distance(home, at);
    if (far < home.shore + 34 || far > 420) return;
    const known = isFound(home.id);
    place({
      x: home.x,
      y: (home.model.height ?? 8) + 2.2,
      z: home.z,
      text: known ? home.name : PLACE_TEXT[home.id].teaser || '?',
      kind: known ? 'sted' : 'sted gaet',
    });
  };

  return {
    measure,
    update(animal) {
      list.length = 0;
      if (animal) {
        const seen = glasses.screenOf(animal);
        const { width, height } = stage.size();
        if (seen)
          list.push({
            x: seen.x * width,
            y: Math.max(MARGIN.top, roof(seen.x * width), seen.y * height),
            text: '?',
            kind: 'dyr',
          });
      }
      missions.marks().forEach(place);
      if (!glasses.on) goalSign();
      hud.setTags(list);
    },
  };
};
