import * as THREE from '../../assets/three/three.module.min.js';
import { makeCanvas } from '../../assets/js/core/pictures.js';
import { symbolImage } from '../game/art.js';
import { built, sea } from '../game/state.js';
import { card } from '../models/kit.js';
import { FRAME, WATERLINE, flagsFor, papersFor, setFor } from '../quay/set.js';
import { LENS } from './view.js';

const EYE = 2.4;
const BOAT = 1700;
const AHEAD = 1840;
const AWAY = { himmel: 430, fjern: 330, skib: 7.5, bag: 2.5, kaj: 1.25, folk: 1.5 };
const SHARP = { himmel: 1.4, fjern: 1, skib: 1.5, bag: 2, kaj: 1.4, folk: 2.2 };

const noteImage = ({ width, height, fill }) => {
  const [canvas, pen] = makeCanvas(width * 2, height * 2);
  pen.fillStyle = fill;
  pen.strokeStyle = '#2b1d14';
  pen.lineWidth = 6;
  pen.fillRect(0, 0, canvas.width, canvas.height);
  pen.strokeRect(3, 3, canvas.width - 6, canvas.height - 6);
  return canvas;
};

export const buildPaperSet = async ({ night, tall }) => {
  const frame = tall ? FRAME.tall : FRAME.wide;
  const reach = frame.height / 200 / Math.tan((LENS.flat * Math.PI) / 360);
  const centre = (BOAT - frame.x) / 100;
  const group = new THREE.Group();
  const leaving = [];
  const flags = flagsFor({ night, built: built(), done: sea().done });
  const images = new Map();
  const edge = (frame.height * (tall ? 0.6 : 2.2)) / 2;

  const picture = (sheet, id, scale) => {
    const key = `${sheet}#${id}`;
    if (!images.has(key)) images.set(key, symbolImage(sheet, id, scale));
    return images.get(key);
  };

  const entries = setFor(flags).filter(
    ({ x, width, layer }) =>
      layer === 'himmel' || layer === 'fjern' || (x + width > frame.x - edge && x < frame.x + edge),
  );
  await Promise.all(
    entries.map(async entry => {
      const { layer: drawn, x, y, width, height, id, flip } = entry;
      const layer = id === 'kaptajn' ? 'folk' : drawn;
      const away = AWAY[layer];
      const grow = (reach + away) / reach;
      const image = await picture(entry.sheet, id, SHARP[layer]);
      const mesh = card(image, (width / 100) * grow, (height / 100) * grow);
      const foot = (WATERLINE - y - height) / 100;
      const along = (BOAT - x - width / 2) / 100;
      mesh.rotation.y = Math.PI / 2;
      mesh.position.set(-away, EYE + (foot - EYE) * grow, centre + (along - centre) * grow);
      if (flip) mesh.scale.x = -1;
      if (layer === 'himmel' || layer === 'fjern') {
        mesh.material.fog = false;
        mesh.renderOrder = layer === 'himmel' ? -7 : -6;
      } else {
        mesh.material.alphaTest = 0.4;
        mesh.material.depthWrite = true;
      }
      if (x >= AHEAD && !['himmel', 'fjern'].includes(layer))
        leaving.push({ mesh, from: mesh.position.z });
      group.add(mesh);
    }),
  );

  for (const note of papersFor(flags)) {
    const { x, y, width, height, turn } = note;
    const away = AWAY.bag - 0.12;
    const grow = (reach + away) / reach;
    const mesh = card(noteImage(note), (width / 100) * grow, (height / 100) * grow);
    const along = (BOAT - x - width / 2) / 100;
    mesh.rotation.set(0, Math.PI / 2, (-turn * Math.PI) / 180, 'YXZ');
    mesh.position.set(
      -away,
      EYE + ((WATERLINE - y - height) / 100 - EYE) * grow,
      centre + (along - centre) * grow,
    );
    mesh.material.depthWrite = true;
    group.add(mesh);
  }

  return {
    group,
    night,
    tall,
    pull(share) {
      for (const { mesh, from } of leaving) {
        mesh.position.z = from - share * share * 26;
        mesh.visible = share < 0.995;
      }
    },
    dispose() {
      group.traverse(({ geometry, material }) => {
        geometry?.dispose();
        material?.map?.dispose();
        material?.dispose();
      });
      group.removeFromParent();
    },
  };
};
