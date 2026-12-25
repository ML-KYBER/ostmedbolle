import { buildAfloat } from '../models/afloat/index.js';
import { card } from '../models/kit.js';

const signImage = text => {
  const canvas = document.createElement('canvas'),
    pen = canvas.getContext('2d');
  canvas.width = 256;
  canvas.height = 160;
  pen.fillStyle = '#2b1d14';
  pen.beginPath();
  pen.roundRect(4, 4, 248, 152, 26);
  pen.fill();
  pen.fillStyle = '#fff6de';
  pen.beginPath();
  pen.roundRect(14, 14, 228, 132, 18);
  pen.fill();
  pen.fillStyle = '#2b1d14';
  pen.font = '700 104px Fredoka, sans-serif';
  pen.textAlign = 'center';
  pen.textBaseline = 'middle';
  pen.fillText(text, 128, 86);
  return canvas;
};

export const createSignBuoys = ({ ocean, stops, words }) => {
  const { at } = ocean,
    buoys = stops.map(({ x, z }, i) => {
      const buoy = buildAfloat('boeje-roed'),
        sign = card(signImage(words[i]), 1.9, 1.19);
      sign.position.y = 2.3;
      buoy.group.add(sign);
      buoy.group.position.set(x, 0, z);
      ocean.scene.add(buoy.group);
      return { group: buoy.group, sign, x, z };
    });

  return {
    update(time) {
      for (const { group, sign, x, z } of buoys) {
        group.position.y = ocean.height(x, z);
        group.rotation.z = Math.sin(time * 1.4 + x) * 0.09;
        sign.rotation.y = Math.atan2(at.x - x, at.z - z);
      }
    },
    remove() {
      for (const { group } of buoys) ocean.scene.remove(group);
    },
  };
};
