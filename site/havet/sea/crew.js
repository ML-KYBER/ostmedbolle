import * as THREE from '../../assets/three/three.module.min.js';
import { drawingImage } from '../game/art.js';
import { card } from '../models/kit.js';

const WIDE = 1.46;
const VIEW = [-10, -72, 160, 232];
const SCALE = WIDE / 140;
const BACK_HATS = ['kaptajn', 'dykker', 'maage', 'bager'];

const hatPart = (hat, back) => ({
  sheet: back && BACK_HATS.includes(hat) ? 'hatte' : 'gade',
  id: back && BACK_HATS.includes(hat) ? `hat-bag-${hat}` : `hat-${hat}`,
  at: [0, -70, 140, 220],
});

const portrait = async (hat, back) => {
  const parts = back
    ? [
        { sheet: 'folk', id: 'bag-ben', at: [0, 0, 140, 150] },
        { sheet: 'folk', id: 'bag', at: [0, 0, 140, 150] },
      ]
    : [
        { sheet: 'gade', id: 'ben', at: [37.8, 109.5, 34, 50] },
        { sheet: 'gade', id: 'ben', at: [68.6, 109.5, 34, 50] },
        { sheet: 'gade', id: 'bollenaut', at: [0, 0, 140, 150] },
      ];
  if (hat) parts.push(hatPart(hat, back));
  return drawingImage(parts, VIEW, 2.6);
};

export const createCrew = ({ ocean }) => {
  const { scene, camera, boat, motion } = ocean;
  const seat = new THREE.Vector3();
  const group = new THREE.Group();
  const shown = { back: null, front: null };
  let hat;
  let hop = 0;
  let cheer = 0;
  scene.add(group);

  const wear = async id => {
    if (id === hat && shown.back) return;
    hat = id;
    const [back, front] = await Promise.all([portrait(id, true), portrait(id, false)]);
    if (id !== hat) return;
    for (const [name, image] of Object.entries({ back, front })) {
      const old = shown[name];
      const next = card(image, VIEW[2] * SCALE, VIEW[3] * SCALE, { lift: -10 * SCALE });
      next.renderOrder = 3;
      if (old) {
        group.remove(old);
        old.geometry.dispose();
        old.material.map.dispose();
        old.material.dispose();
      }
      shown[name] = next;
      group.add(next);
    }
  };

  return {
    group,
    wear,
    jump() {
      hop = 0.001;
    },
    cheer(seconds = 1.6) {
      cheer = seconds;
    },
    update(dt, time) {
      boat.parts.seat.getWorldPosition(seat);
      const at = motion.boat;
      if (hop) hop = hop + dt / 0.55 >= 1 ? 0 : hop + dt / 0.55;
      cheer = Math.max(0, cheer - dt);
      const lift =
        Math.sin(hop * Math.PI) * 0.7 + Math.abs(Math.sin(cheer * 9)) * 0.22 * (cheer > 0);
      const bob = Math.sin(time * 2.1) * 0.012;
      group.position.set(seat.x, seat.y + lift, seat.z);
      const yaw = Math.atan2(camera.position.x - seat.x, camera.position.z - seat.z);
      group.rotation.set(0, yaw, at.roll * 0.75 * Math.cos(yaw - at.heading), 'YXZ');
      const size = 0.76 + 0.24 * Math.min(1, ocean.view.swing * 1.25);
      group.scale.set(size * (1 - bob), size * (1 + bob), size);
      const facing = Math.cos(yaw - at.heading);
      if (shown.back) shown.back.visible = facing > 0.25;
      if (shown.front) shown.front.visible = facing <= 0.25;
    },
  };
};
