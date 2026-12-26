import { makeCanvas } from '../../assets/js/core/pictures.js';
import { smoothstep } from '../../assets/js/core/easing.js';
import { distance } from '../game/places.js';
import { card } from '../models/kit.js';

const PUFFS = 20;

export const plainImage = image => {
  const [canvas, pen] = makeCanvas(image.width, image.height);
  pen.drawImage(image, 0, 0);
  pen.globalCompositeOperation = 'source-in';
  pen.fillStyle = '#fffdf6';
  pen.fillRect(0, 0, canvas.width, canvas.height);
  return canvas;
};

export const createFogBank = ({ ocean, place, image, veil: plain }) => {
  const { at, scene } = ocean;
  const puffs = [];
  for (let i = 0; i < PUFFS; i++) {
    const turn = (i / PUFFS) * Math.PI * 2 + (i % 2) * 0.1;
    const away = i % 2 ? 66 : 53;
    const width = 44 + (i % 3) * 9;
    const tall = width * (i % 2 ? 0.46 : 0.6);
    const puff = card(image, width, tall, { lift: -4 });
    const veil = card(plain, width, tall, { lift: -4 });
    puff.renderOrder = veil.renderOrder = 4;
    scene.add(puff, veil);
    puffs.push({ puff, veil, turn, away });
  }

  return {
    update(time, { away: far, outer, mist, lifted }) {
      const drawn = smoothstep(outer - 4, outer + 26, far);
      const thin = (1 - drawn) * (1 - smoothstep(0.6, 1, mist) * 0.72);
      for (const { puff, veil, turn, away } of puffs) {
        const spin = turn + time * 0.004;
        const out = away * (1 + lifted * 1.7);
        puff.position.x = place.x + Math.cos(spin) * out;
        puff.position.z = place.z + Math.sin(spin) * out;
        puff.rotation.y = Math.atan2(at.x - puff.position.x, at.z - puff.position.z);
        veil.position.copy(puff.position);
        veil.rotation.y = puff.rotation.y;
        const near = smoothstep(8, 34, distance(at, puff.position));
        puff.material.opacity = drawn * (1 - lifted);
        veil.material.opacity = near * thin * (1 - lifted);
        puff.visible = puff.material.opacity > 0.01;
        veil.visible = veil.material.opacity > 0.01;
      }
    },
  };
};
